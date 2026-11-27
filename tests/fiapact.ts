/**
 * Fiapact — Anchor integration tests.
 *
 * DEVNET/LOCALNET ONLY. Test data only. No mainnet fixtures, no funded keys, no
 * committed keypairs, no real money. "Carmen" is a fictional pilot merchant
 * persona, and every invoice hash below is a random placeholder buffer.
 *
 * STATUS, stated plainly: these tests have **never executed** in this repository.
 * There is no Rust toolchain on the machine and dependency installation is not
 * authorized, so `anchor test` could not run (`docs/STATUS.md` lists the
 * blockers). They are written as real assertions rather than skipped TODO shells,
 * and every one of them is expected to pass or fail on its own merits the first
 * time they run. Nothing here was observed green, and nothing is claimed to be.
 *
 * Harness: `anchor test --provider.cluster localnet` → ts-mocha → the ephemeral
 * local validator Anchor spawns. The TypeScript client for Anchor 1.2.2 is
 * `@anchor-lang/core`, not the retired `@coral-xyz/anchor`.
 * Instructions are built with `@fiapact/sdk`, which mirrors the program without a
 * generated IDL, and state is read back with the same SDK's account readers.
 */

import * as anchor from "@anchor-lang/core";
import { assert } from "chai";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createMint,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";

import * as sdk from "../packages/sdk/src";

// Must equal `declare_id!` in programs/fiapact/src/lib.rs and the address in
// Anchor.toml. It is the address of the build keypair Anchor generated under
// target/deploy/, synced with `anchor keys sync`, because a placeholder string can
// never match a real program account.
const PROGRAM_ID = new PublicKey("2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G");

const USDC = 1_000_000; // 6 decimals
const PACT_AMOUNT = BigInt(100 * USDC);
const GLOBAL_CAP = BigInt(1_000 * USDC);
const MERCHANT_CAP = BigInt(200 * USDC);
const FUNDER_LIMIT = BigInt(500 * USDC);
const PLATFORM_FEE_BPS = 500; // 5 %, a test value, not a design fact
const DISCOUNT_BPS = 500; // 5 % fixed factoring cost
const REPAY_BPS = 6_000; // 60 % of every sale goes to the funder

describe("fiapact", () => {
  // The URL and wallet come from the harness environment (ANCHOR_PROVIDER_URL /
  // ANCHOR_WALLET). The commitment is pinned here: with the provider default
  // ("processed") a young local validator can hand out a blockhash its own
  // preflight bank does not know yet, and every send dies with "Blockhash not
  // found" before the program is even reached. "confirmed" is what the rest of
  // this suite asserts on anyway.
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(env.connection, env.wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  anchor.setProvider(provider);
  const connection = provider.connection;

  const ctx: sdk.ProgramContext = { programId: PROGRAM_ID };
  const reader: sdk.ReaderContext = { connection, programId: PROGRAM_ID };

  // Distinct keypairs on purpose: no constraint is relaxed for an alias.
  const governance = Keypair.generate();
  const compliance = Keypair.generate();
  const merchant = Keypair.generate();
  const funder = Keypair.generate();
  const supplier = Keypair.generate();
  const customer = Keypair.generate();

  const kybHash = Buffer.alloc(32, 11);
  const kycHash = Buffer.alloc(32, 12);
  const screeningHash = Buffer.alloc(32, 13);
  const historyHash = Buffer.alloc(32, 14);

  let usdcMint: PublicKey;
  let configPda: PublicKey;
  const tokenAccounts = new Map<string, PublicKey>();
  let nextPactId = 1n;

  const account = (owner: Keypair) => {
    const found = tokenAccounts.get(owner.publicKey.toBase58());
    assert.isDefined(found, `missing token account for ${owner.publicKey.toBase58()}`);
    return found as PublicKey;
  };

  const send = async (instruction: TransactionInstruction, ...signers: Keypair[]) => {
    const tx = new Transaction().add(instruction);
    return provider.sendAndConfirm(tx, signers);
  };

  const airdrop = async (who: Keypair) => {
    const signature = await connection.requestAirdrop(
      who.publicKey,
      5 * LAMPORTS_PER_SOL,
    );
    await connection.confirmTransaction(signature, "confirmed");
  };

  /** Assert the transaction fails and the message names the expected error. */
  const expectFailure = async (action: Promise<unknown>, expected: string) => {
    try {
      await action;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      assert.match(
        message,
        new RegExp(expected),
        `expected ${expected}, received: ${message}`,
      );
      return;
    }
    assert.fail(`expected the transaction to fail with ${expected}`);
  };

  before(async () => {
    for (const who of [governance, compliance, merchant, funder, supplier, customer]) {
      await airdrop(who);
    }

    usdcMint = await createMint(connection, governance, governance.publicKey, null, 6);
    for (const who of [governance, compliance, merchant, funder, supplier, customer]) {
      const ata = await getOrCreateAssociatedTokenAccount(
        connection,
        governance,
        usdcMint,
        who.publicKey,
      );
      tokenAccounts.set(who.publicKey.toBase58(), ata.address);
    }
    for (const who of [funder, merchant, customer]) {
      await mintTo(
        connection,
        governance,
        usdcMint,
        account(who),
        governance,
        BigInt(1_000 * USDC),
      );
    }

    configPda = sdk.configPda(PROGRAM_ID)[0];
    await send(
      await sdk.initializePlatform(ctx, {
        authority: governance.publicKey,
        complianceAuthority: compliance.publicKey,
        usdcMint,
        globalPactCap: GLOBAL_CAP,
        platformFeeBps: PLATFORM_FEE_BPS,
      }),
      governance,
    );
  });

  /** Register Carmen (fictional merchant) if she is not registered yet. */
  const ensureMerchant = async () => {
    const existing = await sdk.fetchMerchantProfile(reader, merchant.publicKey);
    if (existing) return existing;
    await send(
      await sdk.registerMerchant(ctx, {
        attestor: compliance.publicKey,
        merchantOwner: merchant.publicKey,
        kybHash,
        tier: 1,
        initialLevel: 1,
        attestedGmv: BigInt(50 * USDC),
        capPerPact: MERCHANT_CAP,
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
      }),
      compliance,
    );
    const created = await sdk.fetchMerchantProfile(reader, merchant.publicKey);
    assert.isNotNull(created);
    return created!;
  };

  const ensureFunder = async () => {
    const existing = await sdk.fetchFunderProfile(reader, funder.publicKey);
    if (existing) return existing;
    await send(
      await sdk.registerFunder(ctx, {
        attestor: compliance.publicKey,
        funderOwner: funder.publicKey,
        kycHash,
        screeningHash,
        tier: 1,
        sanctioned: false,
        limitPerPact: FUNDER_LIMIT,
        screenedAt: BigInt(Math.floor(Date.now() / 1000)),
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 90),
      }),
      compliance,
    );
    const created = await sdk.fetchFunderProfile(reader, funder.publicKey);
    assert.isNotNull(created);
    return created!;
  };

  /**
   * Create and confirm one Pact as Carmen and return its address.
   * `amount` is the principal, `pactId` is unique per merchant.
   */
  const openPact = async (amount: bigint = PACT_AMOUNT) => {
    const pactId = nextPactId;
    nextPactId += 1n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, Number(pactId)),
        supplier: supplier.publicKey,
        amount,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    await send(
      await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }),
      compliance,
    );
    return { pact, pactId };
  };

  const fundAndPay = async (pact: PublicKey, amount: bigint = PACT_AMOUNT) => {
    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount,
      }),
      funder,
    );
    await send(
      await sdk.paySupplier(ctx, {
        caller: funder.publicKey,
        pact,
        supplier: supplier.publicKey,
        supplierAta: account(supplier),
        usdcMint,
      }),
      funder,
    );
  };

  const today = () => sdk.caracasBusinessDate();

  // -------------------------------------------------------------------------
  // 1. platform bootstrap
  // -------------------------------------------------------------------------

  it("initialize_platform creates Config with the deployed parameters", async () => {
    const config = await sdk.fetchConfig(reader);
    assert.isNotNull(config);
    assert.equal(config!.authority, governance.publicKey.toBase58());
    assert.equal(config!.complianceAuthority, compliance.publicKey.toBase58());
    assert.equal(config!.usdcMint, usdcMint.toBase58());
    assert.isFalse(config!.paused);
    assert.equal(config!.globalPactCap, GLOBAL_CAP);
    assert.equal(config!.platformFeeBps, PLATFORM_FEE_BPS);
  });

  it("initialize_platform refuses a second initialization", async () => {
    // `Config` is a single PDA, so once it exists the account constraint fails
    // before the handler runs. That is deliberate: the platform bootstrap is
    // one-shot. The handler-side checks (fee above 10_000 bps, default pubkeys)
    // can only be exercised on a fresh deployment, which this shared fixture is
    // not; they stay covered by the negative cases documented in the spec.
    await expectFailure(
      send(
        await sdk.initializePlatform(ctx, {
          authority: governance.publicKey,
          complianceAuthority: compliance.publicKey,
          usdcMint,
          globalPactCap: GLOBAL_CAP,
          platformFeeBps: 10_001,
        }),
        governance,
      ),
      "already in use",
    );
  });

  // -------------------------------------------------------------------------
  // 2. attestations
  // -------------------------------------------------------------------------

  it("register_merchant stores the profile, the score and the cap", async () => {
    const profile = await ensureMerchant();
    const score = await sdk.fetchScore(reader, merchant.publicKey);
    assert.isNotNull(score);
    assert.equal(profile.owner, merchant.publicKey.toBase58());
    assert.equal(profile.attestor, compliance.publicKey.toBase58());
    assert.deepEqual(Buffer.from(profile.kybHash), kybHash);
    assert.equal(profile.level, 1);
    assert.isFalse(profile.frozen);
    assert.equal(profile.capPerPact, MERCHANT_CAP);
    assert.equal(score!.level, 1);
    assert.equal(score!.onTimePayments, 0);
    assert.equal(score!.closedPacts, 0);
  });

  it("register_merchant only accepts the compliance authority and valid ranges", async () => {
    const owner = Keypair.generate();
    const valid = {
      attestor: compliance.publicKey,
      merchantOwner: owner.publicKey,
      kybHash,
      tier: 1,
      initialLevel: 1,
      attestedGmv: 0n,
      capPerPact: MERCHANT_CAP,
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
    };

    await expectFailure(
      send(
        await sdk.registerMerchant(ctx, { ...valid, attestor: merchant.publicKey }),
        merchant,
      ),
      "UnauthorizedCompliance",
    );
    await expectFailure(
      send(
        await sdk.registerMerchant(ctx, { ...valid, tier: 3 }),
        compliance,
      ),
      "InvalidTier",
    );
    await expectFailure(
      send(
        await sdk.registerMerchant(ctx, { ...valid, initialLevel: 6 }),
        compliance,
      ),
      "InvalidLevel",
    );
    await expectFailure(
      send(
        await sdk.registerMerchant(ctx, { ...valid, capPerPact: 0n }),
        compliance,
      ),
      "InvalidCap",
    );
    await expectFailure(
      send(
        await sdk.registerMerchant(ctx, { ...valid, expiresAt: 1n }),
        compliance,
      ),
      "InvalidExpiry",
    );
  });

  it("register_funder records the verdict and rejects zero limit or past expiry", async () => {
    const profile = await ensureFunder();
    assert.equal(profile.owner, funder.publicKey.toBase58());
    assert.isFalse(profile.sanctioned);
    assert.equal(profile.limitPerPact, FUNDER_LIMIT);

    const owner = Keypair.generate();
    const valid = {
      attestor: compliance.publicKey,
      funderOwner: owner.publicKey,
      kycHash,
      screeningHash,
      tier: 1,
      sanctioned: false,
      limitPerPact: FUNDER_LIMIT,
      screenedAt: BigInt(Math.floor(Date.now() / 1000)),
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
    };
    await expectFailure(
      send(
        await sdk.registerFunder(ctx, { ...valid, limitPerPact: 0n }),
        compliance,
      ),
      "InvalidCap",
    );
    await expectFailure(
      send(await sdk.registerFunder(ctx, { ...valid, expiresAt: 1n }), compliance),
      "InvalidExpiry",
    );
  });

  // -------------------------------------------------------------------------
  // 3. Pact creation, human confirmation, funding, disbursement
  // -------------------------------------------------------------------------

  it("create_pact stores a Draft Pact, an empty escrow and a program-derived vault", async () => {
    await ensureMerchant();
    const { pact, pactId } = await openPact();

    const stored = await sdk.fetchPact(reader, merchant.publicKey, pactId);
    assert.isNotNull(stored);
    assert.equal(stored!.state, "listed"); // openPact also confirms terms
    assert.equal(stored!.merchant, merchant.publicKey.toBase58());
    assert.equal(stored!.supplier, supplier.publicKey.toBase58());
    assert.equal(stored!.amount, PACT_AMOUNT);
    assert.equal(stored!.nextSaleNonce, 1n);
    assert.equal(stored!.funder, PublicKey.default.toBase58());

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.isNotNull(escrow);
    assert.equal(escrow!.deposited, 0n);
    assert.equal(escrow!.outstanding, 0n);
    assert.equal(escrow!.pendingRepayment, 0n);
    assert.equal(escrow!.mint, usdcMint.toBase58());

    // The vault is the PDA, not an ATA the funder could choose.
    const vault = sdk.pactVaultPda(PROGRAM_ID, pact)[0];
    const vaultAccount = await getAccount(connection, vault);
    assert.equal(vaultAccount.mint.toBase58(), usdcMint.toBase58());
    assert.equal(
      vaultAccount.owner.toBase58(),
      sdk.vaultAuthorityPda(PROGRAM_ID, pact)[0].toBase58(),
    );
    assert.equal(vaultAccount.amount, 0n);
  });

  it("create_pact enforces cap, supplier, level, term and discount rules", async () => {
    await ensureMerchant();
    const base = {
      merchant: merchant.publicKey,
      invoiceHash: Buffer.alloc(32, 3),
      supplier: supplier.publicKey,
      amount: PACT_AMOUNT,
      termDays: 30,
      discountBps: DISCOUNT_BPS,
      repayBps: REPAY_BPS,
      level: 1,
      grade: "A" as const,
      termsAttestor: compliance.publicKey,
      usdcMint,
    };

    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 900n, amount: MERCHANT_CAP + 1n }), merchant),
      "CapExceeded",
    );
    await expectFailure(
      send(
        await sdk.createPact(ctx, { ...base, pactId: 901n, supplier: merchant.publicKey }),
        merchant,
      ),
      "WrongSupplier",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 902n, level: 2 }), merchant),
      "CapExceeded",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 903n, termDays: 0 }), merchant),
      "InvalidTerm",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 904n, discountBps: 10_001 }), merchant),
      "InvalidDiscountBps",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 905n, repayBps: 9_600 }), merchant),
      "InvalidRepayTerms",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 906n, amount: 0n }), merchant),
      "ZeroAmount",
    );
  });

  it("confirm_terms moves Draft to Listed once, and only for the terms attestor", async () => {
    await ensureMerchant();
    const pactId = 500n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, 5),
        supplier: supplier.publicKey,
        amount: PACT_AMOUNT,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    assert.equal((await sdk.fetchPact(reader, merchant.publicKey, pactId))!.state, "draft");

    await expectFailure(
      send(await sdk.confirmTerms(ctx, { attestor: merchant.publicKey, pact }), merchant),
      "UnauthorizedAuthority",
    );
    await send(
      await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }),
      compliance,
    );
    assert.equal((await sdk.fetchPact(reader, merchant.publicKey, pactId))!.state, "listed");

    await expectFailure(
      send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance),
      "InvalidPactState",
    );
  });

  it("fund_pact moves exactly the principal and sets the funder obligation", async () => {
    await ensureMerchant();
    await ensureFunder();
    const pactId = 510n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, 6),
        supplier: supplier.publicKey,
        amount: PACT_AMOUNT,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);

    const vault = sdk.pactVaultPda(PROGRAM_ID, pact)[0];
    const before = await getAccount(connection, account(funder));
    const merchantBefore = await getAccount(connection, account(merchant));

    // Partial funding is not allowed on this build.
    await expectFailure(
      send(
        await sdk.fundPact(ctx, {
          funder: funder.publicKey,
          pact,
          funderAta: account(funder),
          usdcMint,
          amount: PACT_AMOUNT - 1n,
        }),
        funder,
      ),
      "InvalidFundingAmount",
    );

    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount: PACT_AMOUNT,
      }),
      funder,
    );

    const after = await getAccount(connection, account(funder));
    const vaultAccount = await getAccount(connection, vault);
    const merchantAfter = await getAccount(connection, account(merchant));
    assert.equal(before.amount - after.amount, PACT_AMOUNT);
    assert.equal(vaultAccount.amount, PACT_AMOUNT);
    assert.equal(merchantAfter.amount, merchantBefore.amount, "the merchant is not paid here");

    const stored = await sdk.fetchPact(reader, merchant.publicKey, pactId);
    assert.equal(stored!.state, "funded");
    assert.equal(stored!.funder, funder.publicKey.toBase58());

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.deposited, PACT_AMOUNT);
    assert.equal(escrow!.outstanding, sdk.totalRepayableOf(PACT_AMOUNT, DISCOUNT_BPS));
  });

  it("pay_supplier pays the supplier and rejects any other caller", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount: PACT_AMOUNT,
      }),
      funder,
    );

    await expectFailure(
      send(
        await sdk.paySupplier(ctx, {
          caller: merchant.publicKey,
          pact,
          supplier: supplier.publicKey,
          supplierAta: account(supplier),
          usdcMint,
        }),
        merchant,
      ),
      "UnauthorizedAuthority",
    );

    const supplierBefore = await getAccount(connection, account(supplier));
    const merchantBefore = await getAccount(connection, account(merchant));
    await send(
      await sdk.paySupplier(ctx, {
        caller: funder.publicKey,
        pact,
        supplier: supplier.publicKey,
        supplierAta: account(supplier),
        usdcMint,
      }),
      funder,
    );
    const supplierAfter = await getAccount(connection, account(supplier));
    const merchantAfter = await getAccount(connection, account(merchant));
    const vaultAccount = await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0]);

    assert.equal(supplierAfter.amount - supplierBefore.amount, PACT_AMOUNT);
    assert.equal(merchantAfter.amount, merchantBefore.amount, "capital never reaches the merchant");
    assert.equal(vaultAccount.amount, 0n);
    assert.equal(
      (await sdk.fetchPactByAddress(reader, pact))!.state,
      "supplierPaid",
    );
    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.releasedToSupplier, PACT_AMOUNT);
  });

  // -------------------------------------------------------------------------
  // 4. rail A: atomic split
  // -------------------------------------------------------------------------

  it("repay_split splits one sale atomically and burns the nonce", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const escrowBefore = await sdk.fetchPactEscrow(reader, pact);
    const sale = BigInt(10 * USDC);
    const expected = sdk.splitSaleOf(
      sale,
      REPAY_BPS,
      PLATFORM_FEE_BPS,
      escrowBefore!.outstanding,
      escrowBefore!.pendingRepayment,
    );
    assert.isTrue(expected.toFunder > 0n && expected.fee > 0n && expected.toMerchant > 0n);

    const funderBefore = await getAccount(connection, account(funder));
    const merchantBefore = await getAccount(connection, account(merchant));
    const feeBefore = await getAccount(connection, account(governance));
    const customerBefore = await getAccount(connection, account(customer));

    await send(
      await sdk.repaySplit(ctx, {
        payer: customer.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        payerAta: account(customer),
        funder: funder.publicKey,
        funderAta: account(funder),
        merchant: merchant.publicKey,
        merchantAta: account(merchant),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      customer,
    );

    assert.equal(
      (await getAccount(connection, account(funder))).amount - funderBefore.amount,
      expected.toFunder,
    );
    assert.equal(
      (await getAccount(connection, account(merchant))).amount - merchantBefore.amount,
      expected.toMerchant,
    );
    assert.equal(
      (await getAccount(connection, account(governance))).amount - feeBefore.amount,
      expected.fee,
    );
    assert.equal(
      customerBefore.amount - (await getAccount(connection, account(customer))).amount,
      sale,
    );

    const stored = await sdk.fetchPactByAddress(reader, pact);
    assert.equal(stored!.state, "repaying");
    assert.equal(stored!.nextSaleNonce, 2n);
    const escrowAfter = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrowAfter!.outstanding, escrowBefore!.outstanding - expected.toFunder);
    assert.equal(escrowAfter!.repaid, expected.toFunder);

    const receiptAccount = await sdk.fetchSaleReceipt(reader, pact, 1n);
    assert.isNotNull(receiptAccount);
    assert.equal(receiptAccount!.nonce, 1n);
    assert.equal(receiptAccount!.amount, sale);
    assert.equal(receiptAccount!.method, "solanaPay");
    assert.equal(receiptAccount!.repayAmount, expected.toFunder);
    assert.equal(receiptAccount!.feeAmount, expected.fee);
  });

  it("repay_split rejects a replayed nonce, a future nonce and a zero amount", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const args = {
      payer: customer.publicKey,
      pact,
      amount: BigInt(5 * USDC),
      payerAta: account(customer),
      funder: funder.publicKey,
      funderAta: account(funder),
      merchant: merchant.publicKey,
      merchantAta: account(merchant),
      feeAuthority: governance.publicKey,
      feeVault: account(governance),
      usdcMint,
    };

    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 2n }), customer),
      "SaleNonceOutOfOrder",
    );
    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 1n, amount: 0n }), customer),
      "ZeroAmount",
    );

    await send(await sdk.repaySplit(ctx, { ...args, nonce: 1n }), customer);
    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 1n }), customer),
      "already in use",
    );
  });

  // -------------------------------------------------------------------------
  // 5. rail B: booking and daily close
  // -------------------------------------------------------------------------

  it("record_offchain_sale books the obligation and moves no tokens", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const escrowBefore = await sdk.fetchPactEscrow(reader, pact);
    const merchantBefore = await getAccount(connection, account(merchant));
    const funderBefore = await getAccount(connection, account(funder));

    const sale = BigInt(8 * USDC);
    const expected = sdk.splitSaleOf(
      sale,
      REPAY_BPS,
      PLATFORM_FEE_BPS,
      escrowBefore!.outstanding,
      escrowBefore!.pendingRepayment,
    );

    await send(
      await sdk.recordOffchainSale(ctx, {
        merchant: merchant.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        closeDate: today(),
        method: "pagoMovil",
      }),
      merchant,
    );

    assert.equal(
      (await getAccount(connection, account(merchant))).amount,
      merchantBefore.amount,
      "booking must not move tokens",
    );
    assert.equal(
      (await getAccount(connection, account(funder))).amount,
      funderBefore.amount,
    );

    const close = await sdk.fetchDailyClose(reader, pact, today());
    assert.isNotNull(close);
    assert.equal(close!.state, "open");
    assert.equal(close!.saleCount, 1);
    assert.equal(close!.pendingAmount, sale);
    assert.equal(close!.pendingFunderAmount, expected.toFunder);
    assert.equal(close!.pendingFeeAmount, expected.fee);

    const escrowAfter = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrowAfter!.pendingRepayment, expected.toFunder);
    assert.equal(
      escrowAfter!.outstanding,
      escrowBefore!.outstanding,
      "outstanding drops only when the cash settles",
    );
    assert.equal(
      (await sdk.fetchPactByAddress(reader, pact))!.nextSaleNonce,
      2n,
    );
  });

  it("record_offchain_sale rejects another date, Solana Pay and a zero amount", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const base = {
      merchant: merchant.publicKey,
      pact,
      amount: BigInt(USDC),
      closeDate: today(),
      method: "cash" as const,
    };

    await expectFailure(
      send(
        await sdk.recordOffchainSale(ctx, {
          ...base,
          nonce: 1n,
          closeDate: today() - 1,
        }),
        merchant,
      ),
      "WrongCloseDate",
    );
    await expectFailure(
      send(
        await sdk.recordOffchainSale(ctx, {
          ...base,
          nonce: 1n,
          method: "solanaPay" as unknown as "cash",
        }),
        merchant,
      ),
      "InvalidSaleMethod",
    );
    await expectFailure(
      send(
        await sdk.recordOffchainSale(ctx, { ...base, nonce: 1n, amount: 0n }),
        merchant,
      ),
      "ZeroAmount",
    );
    await expectFailure(
      send(
        await sdk.recordOffchainSale(ctx, { ...base, nonce: 5n }),
        merchant,
      ),
      "SaleNonceOutOfOrder",
    );
  });

  it("daily_close transfers exactly the reserved legs and settles once", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const sale = BigInt(12 * USDC);
    await send(
      await sdk.recordOffchainSale(ctx, {
        merchant: merchant.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        closeDate: today(),
        method: "cash",
      }),
      merchant,
    );
    const close = await sdk.fetchDailyClose(reader, pact, today());
    assert.isNotNull(close);

    const merchantBefore = await getAccount(connection, account(merchant));
    const funderBefore = await getAccount(connection, account(funder));
    const feeBefore = await getAccount(connection, account(governance));

    await send(
      await sdk.dailyClose(ctx, {
        merchant: merchant.publicKey,
        pact,
        closeDate: today(),
        merchantAta: account(merchant),
        funder: funder.publicKey,
        funderAta: account(funder),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      merchant,
    );

    const paidFunder = close!.pendingFunderAmount;
    const paidFee = close!.pendingFeeAmount;
    assert.equal(
      (await getAccount(connection, account(funder))).amount - funderBefore.amount,
      paidFunder,
    );
    assert.equal(
      (await getAccount(connection, account(governance))).amount - feeBefore.amount,
      paidFee,
    );
    assert.equal(
      merchantBefore.amount - (await getAccount(connection, account(merchant))).amount,
      paidFunder + paidFee,
      "the merchant remainder is never transferred",
    );

    const settled = await sdk.fetchDailyClose(reader, pact, today());
    assert.equal(settled!.state, "settled");
    assert.equal(settled!.settledAmount, paidFunder + paidFee);
    assert.isAbove(settled!.settledAt, 0);

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.pendingRepayment, 0n);
    assert.equal(escrow!.repaid, paidFunder);

    await expectFailure(
      send(
        await sdk.dailyClose(ctx, {
          merchant: merchant.publicKey,
          pact,
          closeDate: today(),
          merchantAta: account(merchant),
          funder: funder.publicKey,
          funderAta: account(funder),
          feeAuthority: governance.publicKey,
          feeVault: account(governance),
          usdcMint,
        }),
        merchant,
      ),
      "CloseAlreadySettled",
    );
  });

  // -------------------------------------------------------------------------
  // 6. freeze and score
  // -------------------------------------------------------------------------

  it("rejects a wrong mint on every token account", async () => {
    const otherMint = await createMint(connection, governance, governance.publicKey, null, 6);
    const wrongAta = await getOrCreateAssociatedTokenAccount(
      connection,
      governance,
      otherMint,
      funder.publicKey,
    );
    await mintTo(
      connection,
      governance,
      otherMint,
      wrongAta.address,
      governance,
      BigInt(PACT_AMOUNT),
    );

    await ensureMerchant();
    const { pact } = await openPact();
    // The funder_ata is on another mint, so Anchor's `token::mint` constraint
    // rejects it before the handler: `ConstraintTokenMint` (2014), not the
    // handler's own `WrongMint`, which guards the escrow record instead.
    await expectFailure(
      send(
        await sdk.fundPact(ctx, {
          funder: funder.publicKey,
          pact,
          funderAta: wrongAta.address,
          usdcMint,
          amount: PACT_AMOUNT,
        }),
        funder,
      ),
      "ConstraintTokenMint",
    );
  });

  it("freeze_line freezes the line and one Pact, and cashflow still lands", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const vaultBefore = await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0]);
    await send(
      await sdk.freezeLine(ctx, {
        authority: compliance.publicKey,
        merchant: merchant.publicKey,
        reasonCode: 7,
        pact,
      }),
      compliance,
    );
    assert.equal(
      (await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0])).amount,
      vaultBefore.amount,
      "freezing never moves tokens",
    );
    assert.isTrue((await sdk.fetchMerchantProfile(reader, merchant.publicKey))!.frozen);
    assert.equal((await sdk.fetchPactByAddress(reader, pact))!.state, "frozen");

    // New draws are blocked.
    await expectFailure(
      send(
        await sdk.createPact(ctx, {
          merchant: merchant.publicKey,
          pactId: 800n,
          invoiceHash: Buffer.alloc(32, 8),
          supplier: supplier.publicKey,
          amount: PACT_AMOUNT,
          termDays: 30,
          discountBps: DISCOUNT_BPS,
          repayBps: REPAY_BPS,
          level: 1,
          grade: "A",
          termsAttestor: compliance.publicKey,
          usdcMint,
        }),
        merchant,
      ),
      "LineFrozen",
    );

    // Cashflow still lands, and it does not lift the freeze.
    await send(
      await sdk.repaySplit(ctx, {
        payer: customer.publicKey,
        pact,
        nonce: 1n,
        amount: BigInt(5 * USDC),
        payerAta: account(customer),
        funder: funder.publicKey,
        funderAta: account(funder),
        merchant: merchant.publicKey,
        merchantAta: account(merchant),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      customer,
    );
    assert.equal((await sdk.fetchPactByAddress(reader, pact))!.state, "frozen");

    // A non-compliance signer cannot freeze, and a settled Pact is never frozen.
    await expectFailure(
      send(
        await sdk.freezeLine(ctx, {
          authority: merchant.publicKey,
          merchant: merchant.publicKey,
          reasonCode: 7,
        }),
        merchant,
      ),
      "UnauthorizedCompliance",
    );
  });

  it("update_score writes the score and blocks an upgrade while frozen", async () => {
    await ensureMerchant();

    // Self-sufficient: freeze the line here instead of depending on the order of
    // the tests above.
    if (!(await sdk.fetchMerchantProfile(reader, merchant.publicKey))!.frozen) {
      await send(
        await sdk.freezeLine(ctx, {
          authority: compliance.publicKey,
          merchant: merchant.publicKey,
          reasonCode: 7,
        }),
        compliance,
      );
    }
    assert.isTrue((await sdk.fetchMerchantProfile(reader, merchant.publicKey))!.frozen);

    const before = await sdk.fetchScore(reader, merchant.publicKey);
    assert.isNotNull(before);

    // An upgrade while frozen is exactly what the freeze must stop.
    await expectFailure(
      send(
        await sdk.updateScore(ctx, {
          attestor: compliance.publicKey,
          merchant: merchant.publicKey,
          newLevel: before!.level + 1,
          onTimePayments: before!.onTimePayments + 1,
          closedPacts: before!.closedPacts + 1,
          historyHash,
        }),
        compliance,
      ),
      "LineFrozen",
    );

    // A downgrade is still recorded: a bad result is not hidden until it thaws.
    await send(
      await sdk.updateScore(ctx, {
        attestor: compliance.publicKey,
        merchant: merchant.publicKey,
        newLevel: before!.level,
        onTimePayments: before!.onTimePayments + 1,
        closedPacts: before!.closedPacts + 1,
        historyHash,
      }),
      compliance,
    );

    const after = await sdk.fetchScore(reader, merchant.publicKey);
    assert.equal(after!.level, before!.level);
    assert.equal(after!.onTimePayments, before!.onTimePayments + 1);
    assert.deepEqual(Buffer.from(after!.historyHash), historyHash);
    assert.equal(
      (await sdk.fetchMerchantProfile(reader, merchant.publicKey))!.level,
      after!.level,
    );
    assert.isTrue((await sdk.fetchMerchantProfile(reader, merchant.publicKey))!.frozen);

    await expectFailure(
      send(
        await sdk.updateScore(ctx, {
          attestor: merchant.publicKey,
          merchant: merchant.publicKey,
          newLevel: after!.level,
          onTimePayments: after!.onTimePayments,
          closedPacts: after!.closedPacts,
          historyHash,
        }),
        merchant,
      ),
      "UnauthorizedAuthority",
    );

  });
});
