//! Fiapact — Anchor program (SKELETON).
//!
//! DEVNET ONLY. Test data only. No real money, ever, in this repository.
//!
//! The program owns the four guarantees that make the pitch true:
//!   1. the escrow is custodied by the program, not by the platform;
//!   2. the disbursement goes to the SUPPLIER wallet declared in the Pact,
//!      never to the merchant;
//!   3. every sale splits atomically, in the same transaction, or not at all;
//!   4. a missed daily close freezes the merchant line.
//!
//! STATUS: every instruction body is a stub that returns `Ok(())` with a
//! `TODO(impl)` block describing the checks it must enforce. Nothing is
//! implemented until Rafael gives GO. Reference: docs/architecture.md.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

pub mod errors;
pub mod events;
pub mod state;

use errors::FiapactError;
use events::*;
use state::*;

// PLACEHOLDER. Replace with the real devnet program ID after an authorized
// `anchor deploy` (needs Rafael's GO), and keep Anchor.toml in sync.
declare_id!("Fiapact111111111111111111111111111111111111");

#[program]
pub mod fiapact {
    use super::*;

    /// Create a Pact for one closed order: invoice hash, supplier wallet,
    /// amount, term, discount, suggested level and grade.
    ///
    /// Signers: `merchant` (human who uploads the order).
    /// The terms are a PROPOSAL here. A human must confirm them before the Pact
    /// becomes fundable, and the level suggester (rules or AI) never signs.
    pub fn create_pact(ctx: Context<CreatePact>, args: CreatePactArgs) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - Config.paused == false                       -> PlatformPaused
        //   - MerchantProfile exists, not frozen, not expired -> MerchantNotVerified / LineFrozen
        //   - args.amount > 0 and <= min(tier_cap, global_pact_cap) -> ZeroAmount / CapExceeded
        //   - args.supplier != merchant                    -> WrongSupplier
        //   - args.repay_bps > 0 && <= 10_000              -> InvalidRepayTerms
        //   - args.level <= MerchantProfile.level (no self-upgrade) -> CapExceeded
        // TODO(impl) writes:
        //   - init Pact (seeds ["pact", merchant, pact_id]) state = Draft
        //   - init PactEscrow (seeds ["pact-escrow", pact]) all counters zero
        //   - emit PactCreated
        let _ = args;
        Ok(())
    }

    /// One named, verified funder deposits devnet USDC into this Pact's escrow.
    ///
    /// Signers: `funder`.
    /// Rule for this weekend: one funder <-> one Pact. Multi-funder is phase 2
    /// and needs a licensed partner, so it is NOT implemented here.
    pub fn fund_pact(ctx: Context<FundPact>, amount: u64) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - Config.paused == false                       -> PlatformPaused
        //   - Pact.state == Listed                          -> InvalidPactState
        //   - FunderProfile exists, !sanctioned, not expired -> FunderNotVerified / ScreeningRejected
        //   - amount <= min(FunderProfile.limit_per_pact, Pact.amount) -> CapExceeded
        //   - ctx.accounts.vault.mint == Config.usdc_mint   -> WrongMint
        // TODO(impl) writes:
        //   - spl_token::transfer_checked(funder_ata -> vault, amount)
        //   - Pact.funder = funder, Pact.state = Funded, funded_at
        //   - PactEscrow.deposited += amount, outstanding += amount
        //   - emit PactFunded
        let _ = amount;
        Ok(())
    }

    /// Release the escrow to the supplier wallet declared in the Pact.
    ///
    /// Signers: `funder` (or the platform authority as a fallback operator).
    /// This is the disbursement proof the demo shows. The merchant never
    /// receives nor operates this transfer.
    pub fn pay_supplier(ctx: Context<PaySupplier>) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - Pact.state == Funded                          -> InvalidPactState
        //   - ctx.accounts.supplier.key() == Pact.supplier   -> WrongSupplier
        //   - vault.amount >= Pact.amount                   -> InsufficientEscrow
        //   - vault.mint == Config.usdc_mint                -> WrongMint
        // TODO(impl) writes:
        //   - spl_token::transfer_checked(vault -> supplier_ata, Pact.amount)
        //     signed by the escrow authority PDA
        //   - Pact.state = SupplierPaid, PactEscrow.released_to_supplier += amount
        //   - emit SupplierPaid
        Ok(())
    }

    /// Rail A: split one Solana Pay sale atomically (funder share + platform
    /// fee + merchant remainder) in the SAME transaction as the customer pays.
    ///
    /// Signers: `payer` (the customer at the counter).
    /// The nonce makes the receipt unique: if the SaleReceipt PDA exists, that
    /// nonce is already burned and the instruction fails.
    pub fn repay_split(ctx: Context<RepaySplit>, args: RepaySplitArgs) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - Pact.state in {SupplierPaid, Repaying}         -> InvalidPactState
        //   - args.nonce == Pact-level next nonce (or strictly greater) -> SaleNonceOutOfOrder
        //   - SaleReceipt PDA absent for (pact, nonce)       -> DuplicateSaleNonce
        //   - args.amount > 0                                -> ZeroAmount
        //   - split = amount * Pact.repay_bps / 10_000, capped at outstanding
        //       -> MathOverflow / InsufficientEscrow
        //   - fee = amount * Config.platform_fee_bps / 10_000
        // TODO(impl) writes:
        //   - spl_token::transfer_checked(payer_ata -> funder_ata, to_funder)
        //   - spl_token::transfer_checked(payer_ata -> fee_vault, fee)
        //   - init SaleReceipt (seeds ["sale-receipt", pact, nonce])
        //   - PactEscrow.repaid += to_funder, outstanding -= to_funder
        //   - Pact.state = Repaying | Repaid
        //   - emit SaleSplit
        let _ = args;
        Ok(())
    }

    /// Close one business day (America/Caracas): settle the pending total from
    /// Pago Movil + cash sales, applying the same split as `repay_split`.
    ///
    /// Signers: `merchant`.
    /// If the close is not settled by the deadline, an officer calls
    /// `freeze_line`. A close that arrives late can still be settled; an
    /// incoming repayment is never blocked by a freeze.
    pub fn daily_close(ctx: Context<DailyCloseCtx>, close_date: u32, settled_amount: u64) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - close_date == today in America/Caracas (UTC-4) -> WrongCloseDate
        //   - DailyClose.state == Open                       -> CloseAlreadySettled
        //   - settled_amount <= merchant_ata.amount          -> InsufficientEscrow
        // TODO(impl) writes:
        //   - spl_token::transfer_checked(merchant_ata -> funder_ata, funder share)
        //   - spl_token::transfer_checked(merchant_ata -> fee_vault, fee)
        //   - DailyClose.settled_amount, state = Settled, settled_at
        //   - PactEscrow.repaid / outstanding updated
        //   - emit DayClosed
        let _ = (close_date, settled_amount);
        Ok(())
    }

    /// Freeze a merchant line (and optionally one Pact). New draws, new Pacts
    /// and level upgrades fail; a repayment that already entered still counts.
    ///
    /// Signers: `compliance_authority` (an officer), never the AI agent.
    pub fn freeze_line(ctx: Context<FreezeLine>, reason_code: u8, pact: Option<Pubkey>) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - signer == Config.compliance_authority           -> UnauthorizedCompliance
        // TODO(impl) writes:
        //   - MerchantProfile.frozen = true
        //   - if pact.is_some() -> Pact.state = Frozen
        //   - emit LineFrozen { reason_code }
        // NOTE: this instruction never moves tokens.
        let _ = (reason_code, pact);
        Ok(())
    }

    /// Update the portable score and the merchant level from a new attestation.
    ///
    /// Signers: `attestor` (must equal MerchantProfile.attestor).
    /// Level only goes up when the Pact closed on time. `history_hash` points to
    /// the off-chain export; the export itself is never on chain.
    pub fn update_score(ctx: Context<UpdateScore>, args: UpdateScoreArgs) -> Result<()> {
        let _ = &ctx;
        // TODO(impl) checks:
        //   - signer == MerchantProfile.attestor              -> UnauthorizedAuthority
        //   - MerchantProfile.frozen == false                 -> LineFrozen
        //   - args.new_level in (current_level, MAX_LEVEL]    -> CapExceeded
        // TODO(impl) writes:
        //   - Score.level, on_time_payments, closed_pacts, history_hash, updated_at
        //   - MerchantProfile.level
        //   - emit LevelUpdated
        let _ = args;
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// Instruction arguments
// ---------------------------------------------------------------------------

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CreatePactArgs {
    /// Merchant-chosen sequence number, unique per merchant.
    pub pact_id: u64,
    /// SHA-256 of the closed order / invoice. No PII, no line items.
    pub invoice_hash: [u8; 32],
    /// Supplier wallet that receives the disbursement.
    pub supplier: Pubkey,
    /// Principal, USDC base units (6 decimals on devnet).
    pub amount: u64,
    pub term_days: u16,
    /// Discount in basis points, published as a Pact term.
    pub discount_bps: u16,
    /// Share of each sale routed to the funder, in basis points.
    pub repay_bps: u16,
    /// Suggested level (0..=MAX_LEVEL). A human confirms it.
    pub level: u8,
    pub grade: Grade,
    /// Attestor signature over the proposed terms.
    pub terms_attestor: Pubkey,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RepaySplitArgs {
    /// Unique per Pact. Burning a nonce prevents replaying the same sale.
    pub nonce: u64,
    /// Sale amount in USDC base units.
    pub amount: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct UpdateScoreArgs {
    pub new_level: u8,
    pub on_time_payments: u32,
    pub closed_pacts: u32,
    /// SHA-256 of the off-chain history export.
    pub history_hash: [u8; 32],
}

// ---------------------------------------------------------------------------
// Account contexts
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(args: CreatePactArgs)]
pub struct CreatePact<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [b"merchant", merchant.key().as_ref()],
        bump = merchant_profile.bump,
        has_one = owner,
    )]
    pub merchant_profile: Account<'info, MerchantProfile>,

    /// CHECK: the merchant owner, validated by `has_one = owner` above.
    pub owner: UncheckedAccount<'info>,

    #[account(
        init,
        payer = merchant,
        space = 8 + Pact::INIT_SPACE,
        seeds = [b"pact", merchant.key().as_ref(), &args.pact_id.to_le_bytes()],
        bump,
    )]
    pub pact: Account<'info, Pact>,

    #[account(
        init,
        payer = merchant,
        space = 8 + PactEscrow::INIT_SPACE,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundPact<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(seeds = [b"funder", funder.key().as_ref()], bump = funder_profile.bump)]
    pub funder_profile: Account<'info, FunderProfile>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub funder_ata: Account<'info, TokenAccount>,

    #[account(mut, token::mint = config.usdc_mint, token::authority = escrow_authority)]
    pub vault: Account<'info, TokenAccount>,

    /// CHECK: PDA that owns the vault token account. Validated by the seed.
    #[account(seeds = [b"escrow-authority", pact.key().as_ref()], bump)]
    pub escrow_authority: UncheckedAccount<'info>,

    pub usdc_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PaySupplier<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    #[account(mut, token::mint = config.usdc_mint, token::authority = escrow_authority)]
    pub vault: Account<'info, TokenAccount>,

    /// CHECK: must equal `Pact.supplier`. Checked in the handler.
    pub supplier: UncheckedAccount<'info>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub supplier_ata: Account<'info, TokenAccount>,

    /// CHECK: PDA that signs the vault transfer. Validated by the seed.
    #[account(seeds = [b"escrow-authority", pact.key().as_ref()], bump)]
    pub escrow_authority: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(args: RepaySplitArgs)]
pub struct RepaySplit<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    #[account(
        init,
        payer = payer,
        space = 8 + SaleReceipt::INIT_SPACE,
        seeds = [b"sale-receipt", pact.key().as_ref(), &args.nonce.to_le_bytes()],
        bump,
    )]
    pub sale_receipt: Account<'info, SaleReceipt>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub payer_ata: Account<'info, TokenAccount>,

    /// CHECK: the Pact funder wallet, checked against `Pact.funder`.
    #[account(mut, address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub funder_ata: Account<'info, TokenAccount>,

    /// CHECK: platform fee vault owner. Checked against `Config.authority`.
    #[account(address = config.authority)]
    pub fee_authority: UncheckedAccount<'info>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub fee_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(close_date: u32)]
pub struct DailyCloseCtx<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    #[account(
        mut,
        seeds = [b"daily-close", pact.key().as_ref(), &close_date.to_le_bytes()],
        bump = daily_close.bump,
    )]
    pub daily_close: Account<'info, DailyClose>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub merchant_ata: Account<'info, TokenAccount>,

    /// CHECK: the Pact funder wallet, checked against `Pact.funder`.
    #[account(mut, address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub funder_ata: Account<'info, TokenAccount>,

    /// CHECK: platform fee vault owner, checked against `Config.authority`.
    #[account(address = config.authority)]
    pub fee_authority: UncheckedAccount<'info>,

    #[account(mut, token::mint = config.usdc_mint)]
    pub fee_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct FreezeLine<'info> {
    pub authority: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump, has_one = compliance_authority)]
    pub config: Account<'info, Config>,

    /// CHECK: must equal `Config.compliance_authority`. Validated by `has_one`.
    pub compliance_authority: UncheckedAccount<'info>,

    #[account(mut)]
    pub merchant_profile: Account<'info, MerchantProfile>,

    /// Optional Pact to freeze alongside the merchant line.
    pub pact: Option<Account<'info, Pact>>,
}

#[derive(Accounts)]
#[instruction(args: UpdateScoreArgs)]
pub struct UpdateScore<'info> {
    pub attestor: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub merchant_profile: Account<'info, MerchantProfile>,

    #[account(
        mut,
        seeds = [b"score", merchant_profile.owner.as_ref()],
        bump = score.bump,
        has_one = merchant,
    )]
    pub score: Account<'info, Score>,

    /// CHECK: must equal `MerchantProfile.owner`. Validated by `has_one`.
    pub merchant: UncheckedAccount<'info>,
}
