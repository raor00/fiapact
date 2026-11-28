/**
 * Seed the Fiapact catalog demo on localnet or devnet, with TEST DATA only.
 *
 * It creates, in this order and only when each account is missing:
 *
 *   1. `Config`            (initialize_platform)      officer = authority
 *   2. USDC ATAs           (officer pays the rent)    supplier settlement, funder, borrower, fee vault
 *   3. `MarketConfig`      (initialize_market)        single-line MVP, short demo windows
 *   4. `SupplierProfile`   (register_supplier)        Distribuidora Aurora (fictional)
 *   5. `Listing`           (create_listing)           FRS-IP13-SIL, 40 x US$2.00
 *   6. `MerchantProfile`   (register_merchant)        Carmen (fictional borrower)
 *   7. `FunderProfile`     (register_funder)          Luis (fictional funder)
 *
 * Then `scripts/demo-catalog.ts` drives the catalog Pact spine on top of it.
 *
 * WHAT THIS SCRIPT NEVER DOES
 *   - solana-keygen: no key is generated, derived into a file, printed or moved.
 *     It reads EXISTING keypair files from paths you name (or the CLI wallet).
 *   - mainnet: any RPC URL mentioning mainnet is refused before connecting.
 *   - deploy: the program must already be on the cluster, and `--program-id`
 *     says which one. No `anchor deploy`, no program upgrade.
 *   - send: without `--send` it only prints the instructions it would build.
 *
 * Any address, hash, amount or date below is a placeholder or test data. The
 * two values that are real decisions (the level limits and the fee) are
 * arguments so the script never invents them.
 *
 * Usage (see scripts/README.md for the full walkthrough):
 *
 *   npx ts-node scripts/seed-catalog.ts --program-id <id> --mint <test-usdc-mint> --derive-only
 *   npx ts-node scripts/seed-catalog.ts --program-id <id> --mint <test-usdc-mint> \
 *     --aurora-keypair ~/.config/solana/fiapact-aurora.json \
 *     --carmen-keypair ~/.config/solana/fiapact-carmen.json \
 *     --luis-keypair   ~/.config/solana/fiapact-luis.json \
 *     --create-atas --send
 */

import {
  PublicKey,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";

import {
  createListing,
  decodeSupplierProfile,
  fetchConfig,
  funderProfilePda,
  initializeMarket,
  initializePlatform,
  listingPda,
  marketConfigPda,
  merchantProfilePda,
  registerFunder,
  registerMerchant,
  registerSupplier,
  supplierProfilePda,
  configPda,
} from "../packages/sdk/src";
import type { ReaderContext } from "../packages/sdk/src";

import {
  CLI_KEYPAIR_PATH,
  DemoError,
  accountExists,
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

const HELP = `
seed-catalog.ts — create the Fiapact catalog demo accounts (localnet/devnet, test data)

Required
  --program-id <base58>          the deployed Fiapact program on this cluster
  --mint <base58>                a test USDC mint you already created (6 decimals)

Signers (all read-only; the script never creates a key)
  --keypair <path>               officer / platform authority (default: Solana CLI wallet)
  --aurora-keypair <path>        fictional supplier (default: ~/.config/solana/fiapact-aurora.json)
  --carmen-keypair <path>        fictional borrower (default: ~/.config/solana/fiapact-carmen.json)
  --luis-keypair <path>          fictional funder   (default: ~/.config/solana/fiapact-luis.json)
  --buyer-keypair <path>         optional customer for rail-A settlements
                                 (default: none; demo-catalog needs one for a real sale)

Actions
  --send                         actually submit; without it everything is a plan
  --create-atas                  create the missing USDC token accounts (officer pays)
  --fund-test-tokens <usd>       mint test USDC to Luis and Carmen (needs the mint authority key)
  --derive-only                  print every PDA/ATA and exit, without touching the network

Design values (defaults are placeholders, not signed policy)
  --level1-limit <usd>           100    spec 002 §7.2 example
  --level2-limit <usd>           250
  --level3-limit <usd>           500
  --level4-limit <usd>           500    TBD in spec 002 §7.2: repeats level 3
  --level5-limit <usd>           500    TBD in spec 002 §7.2: repeats level 3
  --global-pact-cap <usd>        500
  --platform-fee-bps <n>         0      TBD: Rafael has not signed a fee
  --ship-window-secs <n>         120    demo fixture (spec 003 §5.1 proposal: 72 h)
  --confirm-window-secs <n>      600    demo fixture
  --dispute-window-secs <n>      600    demo fixture
  --help                         this text
`;

interface Inputs {
  rpcUrl: string;
  programId: PublicKey;
  mint: PublicKey;
  officer: ReturnType<typeof loadKeypair>;
  aurora: ReturnType<typeof loadKeypair>;
  carmen: ReturnType<typeof loadKeypair>;
  luis: ReturnType<typeof loadKeypair>;
  mode: RunMode;
  createAtas: boolean;
  fundTestTokens: bigint;
  /** Loaded only when the flag is passed: the buyer is optional for seeding. */
  buyer?: ReturnType<typeof loadKeypair>;
  deriveOnly: boolean;
  levelLimits: readonly bigint[];
  globalPactCap: bigint;
  platformFeeBps: number;
  shipWindowSecs: bigint;
  confirmWindowSecs: bigint;
  disputeWindowSecs: bigint;
}

function readInputs(args: ParsedArgs, mode: RunMode): Inputs {
  const programId = new PublicKey(args.require("program-id"));
  const mint = new PublicKey(args.require("mint"));

  const usd = (flag: string, fallback: string): bigint =>
    toBaseUnits(args.get(flag) ?? fallback, flag);

  const levelLimits = [
    0n,
    usd("level1-limit", "100"),
    usd("level2-limit", "250"),
    usd("level3-limit", "500"),
    // Levels 4-5 are TBD in spec 002 §7.2. The ladder must be non-decreasing or
    // `initialize_platform` rejects it (spec 005 F-11), so they repeat the
    // level-3 cap until real figures exist; a 0 here is a cap below level 3.
    usd("level4-limit", "500"),
    usd("level5-limit", "500"),
  ];

  return {
    rpcUrl: mode.rpcUrl,
    programId,
    mint,
    officer: loadKeypair("keypair", args.get("keypair") ?? CLI_KEYPAIR_PATH),
    aurora: loadKeypair("aurora", args.get("aurora-keypair") ?? personaKeypairPath("aurora")),
    carmen: loadKeypair("carmen", args.get("carmen-keypair") ?? personaKeypairPath("carmen")),
    luis: loadKeypair("luis", args.get("luis-keypair") ?? personaKeypairPath("luis")),
    mode,
    createAtas: args.has("create-atas"),
    fundTestTokens: args.get("fund-test-tokens")
      ? toBaseUnits(args.get("fund-test-tokens")!, "fund-test-tokens")
      : 0n,
    buyer: args.get("buyer-keypair")
      ? loadKeypair("buyer", args.require("buyer-keypair"))
      : undefined,
    deriveOnly: args.has("derive-only"),
    levelLimits,
    globalPactCap: usd("global-pact-cap", "500"),
    platformFeeBps: Number(args.get("platform-fee-bps") ?? "0"),
    shipWindowSecs: BigInt(args.get("ship-window-secs") ?? "120"),
    confirmWindowSecs: BigInt(args.get("confirm-window-secs") ?? "600"),
    disputeWindowSecs: BigInt(args.get("dispute-window-secs") ?? "600"),
  };
}

/** The fictional pilot cast, printer-friendly. */
export const PERSONAS = {
  officer: "Compliance officer (platform authority + compliance authority)",
  carmen: "Carmen — fictional merchant borrower",
  luis: "Luis — fictional funder",
  aurora: "Distribuidora Aurora — fictional supplier",
} as const;

/** `FRS-IP13-SIL`, NUL-padded to the `[u8; 16]` the program stores. */
function skuCode(code: string): Uint8Array {
  const bytes = Buffer.alloc(16);
  Buffer.from(code, "ascii").copy(bytes, 0, 0, 16);
  return Uint8Array.from(bytes);
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help")) {
    console.log(HELP.trim());
    return 0;
  }

  const args = parseArgv(argv, {
    boolean: ["send", "create-atas", "derive-only", "help"],
    string: [
      "rpc",
      "program-id",
      "mint",
      "keypair",
      "aurora-keypair",
      "carmen-keypair",
      "luis-keypair",
      "buyer-keypair",
      "fund-test-tokens",
      "level1-limit",
      "level2-limit",
      "level3-limit",
      "level4-limit",
      "level5-limit",
      "global-pact-cap",
      "platform-fee-bps",
      "ship-window-secs",
      "confirm-window-secs",
      "dispute-window-secs",
    ],
  });

  const mode: RunMode = {
    send: args.has("send"),
    rpcUrl: args.get("rpc") ?? "http://127.0.0.1:8899",
  };
  // Refuse a real network before anything else: not after a plan is printed.
  assertNotMainnet(mode.rpcUrl);
  const input = readInputs(args, mode);

  if (input.platformFeeBps < 0 || input.platformFeeBps > 10_000) {
    throw new DemoError("--platform-fee-bps must be between 0 and 10000");
  }

  const { programId, mint } = input;
  const configAddress = configPda(programId)[0];
  const marketConfigAddress = marketConfigPda(programId)[0];
  const supplierProfile = supplierProfilePda(programId, input.aurora.publicKey)[0];
  // `listing_count` is the PDA seed. A fresh supplier starts at 0; an existing
  // one may already have listings, so the real value is read from chain before
  // anything is created (see the Listing section below).
  const firstListing = listingPda(programId, input.aurora.publicKey, 0)[0];
  const merchantProfile = merchantProfilePda(programId, input.carmen.publicKey)[0];
  const funderProfile = funderProfilePda(programId, input.luis.publicKey)[0];

  const auroraAta = getAssociatedTokenAddressSync(mint, input.aurora.publicKey);
  const carmenAta = getAssociatedTokenAddressSync(mint, input.carmen.publicKey);
  const luisAta = getAssociatedTokenAddressSync(mint, input.luis.publicKey);
  const feeVault = getAssociatedTokenAddressSync(mint, input.officer.publicKey);

  heading("seed-catalog: plan");
  const clusterLabel = mode.rpcUrl.includes("devnet")
    ? "DEVNET (test tokens)"
    : mode.rpcUrl.includes("127.0.0.1") || mode.rpcUrl.includes("localhost")
      ? "localnet"
      : "custom cluster";
  console.log(`cluster          ${mode.rpcUrl}  (${clusterLabel})`);
  console.log(`program          ${programId.toBase58()}`);
  console.log(`mint             ${mint.toBase58()}`);
  console.log(`mode             ${mode.send ? "SEND (transactions will be signed)" : "plan only (no --send)"}`);
  const cast: ReadonlyArray<readonly [string, PublicKey]> = [
    [PERSONAS.officer, input.officer.publicKey],
    [PERSONAS.carmen, input.carmen.publicKey],
    [PERSONAS.luis, input.luis.publicKey],
    [PERSONAS.aurora, input.aurora.publicKey],
  ];
  for (const [description, pubkey] of cast) {
    console.log(`  ${description.padEnd(58)} ${pubkey.toBase58()}`);
  }

  heading("derived addresses");
  const addresses: ReadonlyArray<readonly [string, PublicKey]> = [
    ["Config", configAddress],
    ["MarketConfig", marketConfigAddress],
    ["SupplierProfile (Aurora)", supplierProfile],
    ["Listing FRS-IP13-SIL (index 0)", firstListing],
    ["MerchantProfile (Carmen)", merchantProfile],
    ["FunderProfile (Luis)", funderProfile],
    ["Aurora settlement ATA", auroraAta],
    ["Carmen ATA", carmenAta],
    ["Luis ATA", luisAta],
    ["Fee vault (officer ATA)", feeVault],
  ];
  for (const [label, address] of addresses) {
    console.log(`  ${label.padEnd(28)} ${address.toBase58()}`);
  }

  if (input.deriveOnly) {
    note("--derive-only: no RPC call, no account read, nothing signed.");
    return 0;
  }

  const connection = connect(mode.rpcUrl);
  const reader: ReaderContext = { connection, programId };
  const now = BigInt(Math.floor(Date.now() / 1000));
  const in180Days = now + 180n * 24n * 60n * 60n;

  // ---------------------------------------------------------------- Config
  const configAccount = await fetchConfig(reader);
  if (!configAccount) {
    await runStep(
      connection,
      mode,
      { label: "initialize_platform (creates Config; officer is authority + compliance authority)" },
      [
        await initializePlatform({ programId }, {
          authority: input.officer.publicKey,
          complianceAuthority: input.officer.publicKey,
          usdcMint: mint,
          globalPactCap: input.globalPactCap,
          platformFeeBps: input.platformFeeBps,
          levelLimits: input.levelLimits,
        }),
      ],
      [input.officer],
    );
  } else {
    heading("Config already exists");
    console.log(
      [
        `  authority     ${configAccount.authority}`,
        `  compliance    ${configAccount.complianceAuthority}`,
        `  mint          ${configAccount.usdcMint}`,
        `  global cap    ${formatUsdc(configAccount.globalPactCap)}`,
        `  levels        ${configAccount.levelLimits.map((limit) => formatUsdc(limit)).join(" / ")}`,
      ].join("\n"),
    );
    if (configAccount.usdcMint !== mint.toBase58()) {
      throw new DemoError(
        `Config.usdc_mint is ${configAccount.usdcMint}, but --mint is ${mint.toBase58()}. ` +
          "Refusing to seed profiles and a listing against the wrong mint.",
      );
    }
  }

  // ------------------------------------------------------------------ ATAs
  const ataOwners: Array<readonly [string, PublicKey, PublicKey]> = [
    ["Aurora settlement", input.aurora.publicKey, auroraAta],
    ["Carmen", input.carmen.publicKey, carmenAta],
    ["Luis", input.luis.publicKey, luisAta],
    ["Fee vault (officer)", input.officer.publicKey, feeVault],
  ];
  if (input.buyer) {
    ataOwners.push([
      "Buyer (rail A)",
      input.buyer.publicKey,
      getAssociatedTokenAddressSync(mint, input.buyer.publicKey),
    ]);
  }
  heading("USDC token accounts");
  for (const [label, owner, address] of ataOwners) {
    const info = await connection.getAccountInfo(address, "confirmed");
    if (info) {
      console.log(`  ${label.padEnd(20)} ${short(address)} exists`);
      continue;
    }
    console.log(`  ${label.padEnd(20)} ${short(address)} MISSING`);
    if (!input.createAtas) {
      note("pass --create-atas to create the missing ones (the officer pays the rent)");
      continue;
    }
    if (!mode.send) {
      note("plan mode: would create this associated token account");
      continue;
    }
    const created = await getOrCreateAssociatedTokenAccount(
      connection,
      input.officer,
      mint,
      owner,
    );
    console.log(`  created ${created.address.toBase58()}`);
  }

  // ---------------------------------------------------------- MarketConfig
  if (!(await accountExists(connection, marketConfigAddress, programId))) {
    await runStep(
      connection,
      mode,
      { label: "initialize_market (creates MarketConfig; single-line MVP)" },
      [
        await initializeMarket({ programId }, {
          authority: input.officer.publicKey,
          shipWindowSecs: input.shipWindowSecs,
          confirmWindowSecs: input.confirmWindowSecs,
          disputeWindowSecs: input.disputeWindowSecs,
          maxOrderLines: 1, // MAX_ORDER_LINES: create_order rejects any other width
        }),
      ],
      [input.officer],
    );
  } else {
    heading("MarketConfig already exists");
    note(`max_order_lines must be 1 for create_order; windows come from the account, not this run`);
  }

  // -------------------------------------------------------------- Supplier
  if (!(await accountExists(connection, supplierProfile, programId))) {
    await runStep(
      connection,
      mode,
      { label: `register_supplier (${PERSONAS.aurora})` },
      [
        await registerSupplier({ programId }, {
          attestor: input.officer.publicKey,
          supplierOwner: input.aurora.publicKey,
          settlement: auroraAta,
          // Placeholder hashes: no KYB file is read, and the value says so.
          verificationHash: placeholderHash("test-data/kyb/aurora"),
          screeningHash: placeholderHash("test-data/screening/aurora"),
          category: "accessories",
          expiresAt: in180Days,
        }),
      ],
      [input.officer],
    );
  } else {
    note("SupplierProfile (Aurora) already exists");
  }

  // --------------------------------------------------------------- Listing
  const supplierNow = await readProgramAccount(connection, supplierProfile, programId);
  // Read `listing_count` only when the profile exists; otherwise the supplier is
  // being registered in this very run and the next index is 0.
  const listingIndex = supplierNow ? decodeSupplierProfile(supplierNow.data).listingCount : 0;
  const listing = listingPda(programId, input.aurora.publicKey, listingIndex)[0];
  const listingAccount = await readProgramAccount(connection, listing, programId);
  if (!listingAccount) {
    if (!supplierNow && !mode.send) {
      note(
        "SupplierProfile does not exist yet: the listing is created in this same run, at index 0. " +
          "In plan mode the index cannot be read back, which is expected.",
      );
    }
    await runStep(
      connection,
      mode,
      { label: `create_listing (index ${listingIndex}, FRS-IP13-SIL, 40 units at US$2.00)` },
      [
        await createListing({ programId }, {
          supplierOwner: input.aurora.publicKey,
          listingIndex,
          skuCode: skuCode("FRS-IP13-SIL"),
          titleHash: placeholderHash("test-data/listing/forro-iphone-13-silicona"),
          unit: "unit",
          unitPrice: toBaseUnits("2.00", "unit price"),
          qtyAvailable: 40,
          minOrderQty: 1,
          leadTimeHours: 24,
        }),
      ],
      [input.aurora],
    );
  } else {
    note(`Listing FRS-IP13-SIL already exists at ${short(listing)}`);
  }

  // -------------------------------------------------------------- Borrower
  if (!(await accountExists(connection, merchantProfile, programId))) {
    await runStep(
      connection,
      mode,
      { label: `register_merchant (${PERSONAS.carmen})` },
      [
        await registerMerchant({ programId }, {
          attestor: input.officer.publicKey,
          merchantOwner: input.carmen.publicKey,
          kind: "merchant",
          verification: "kyc",
          incomeSource: "posHistory",
          repayMode: "percentOfIncoming",
          closePeriod: "daily",
          verificationHash: placeholderHash("test-data/kyc/carmen"),
          attestedIncome: toBaseUnits("200.00", "attested income"),
          tier: 1,
          expiresAt: in180Days,
        }),
      ],
      [input.officer],
    );
  } else {
    note("MerchantProfile (Carmen) already exists");
  }

  // ---------------------------------------------------------------- Funder
  if (!(await accountExists(connection, funderProfile, programId))) {
    await runStep(
      connection,
      mode,
      { label: `register_funder (${PERSONAS.luis})` },
      [
        await registerFunder({ programId }, {
          attestor: input.officer.publicKey,
          funderOwner: input.luis.publicKey,
          kycHash: placeholderHash("test-data/kyc/luis"),
          screeningHash: placeholderHash("test-data/screening/luis"),
          tier: 1,
          sanctioned: false,
          limitPerPact: input.globalPactCap,
          screenedAt: now,
          expiresAt: in180Days,
        }),
      ],
      [input.officer],
    );
  } else {
    note("FunderProfile (Luis) already exists");
  }

  // ------------------------------------------------------- Test token funds
  if (input.fundTestTokens > 0n) {
    heading("test token funding");
    note(
      `minting ${formatUsdc(input.fundTestTokens)} test USDC to Luis and Carmen ` +
        "(requires the mint authority key, i.e. the officer wallet)",
    );
    if (!mode.send) {
      note("plan mode: not minted");
    } else {
      const destinations: Array<readonly [string, PublicKey]> = [
        ["Luis", luisAta],
        ["Carmen", carmenAta],
      ];
      if (input.buyer) {
        destinations.push([
          "Buyer",
          getAssociatedTokenAddressSync(mint, input.buyer.publicKey),
        ]);
      } else {
        note(
          "no --buyer-keypair: the buyer of the rail-A settlement is not funded. " +
            "demo-catalog needs a buyer with test USDC to retire the funder obligation.",
        );
      }
      for (const [label, destination] of destinations) {
        const signature = await mintTo(
          connection,
          input.officer,
          mint,
          destination,
          input.officer,
          input.fundTestTokens,
        );
        console.log(`  ${label}: ${formatUsdc(input.fundTestTokens)} minted (${signature})`);
      }
    }
  }

  heading("done");
  if (!mode.send) {
    note("plan mode: nothing was signed or sent. Re-run with --send when it looks right.");
  } else {
    note("seed accounts are on the cluster. Next: scripts/demo-catalog.ts");
  }
  note("all personas, SKUs and hashes above are TEST DATA. Carmen, Luis and Aurora are fictional.");
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof DemoError) {
      console.error(`\nseed-catalog: ${error.message}`);
      process.exitCode = 2;
      return;
    }
    console.error(`\nseed-catalog failed: ${(error as Error).stack ?? error}`);
    process.exitCode = 1;
  });
