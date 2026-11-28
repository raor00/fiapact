//! Fiapact — Anchor program.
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
//! STATUS: every instruction declared by the core spec is implemented.
//! Reference: docs/architecture.md, specs/001-core-implementation.md.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

pub mod errors;
pub mod events;
pub mod state;

use errors::FiapactError;
use events::*;
use state::*;

// PLACEHOLDER. Replace with the real devnet program ID after an authorized
// `anchor deploy` (needs Rafael's GO), and keep Anchor.toml in sync.
declare_id!("2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G");

/// Business date (`yyyymmdd`) in **America/Caracas**, which is UTC-4 with no DST,
/// so a fixed offset is correct and no timezone library is needed.
///
/// Same rule as `caracasBusinessDate()` in `packages/sdk/src/pdas.ts`. A rail-B
/// sale may only be recorded into the current Caracas business date.
fn caracas_business_date(unix_timestamp: i64) -> u32 {
    civil_date_from_days(caracas_days(unix_timestamp))
}

/// Days since the Unix epoch in America/Caracas (UTC-4, fixed offset).
fn caracas_days(unix_timestamp: i64) -> i64 {
    unix_timestamp.saturating_sub(4 * 60 * 60).div_euclid(86_400)
}

/// Inverse of [`civil_date_from_days`]: day number for a `yyyymmdd` Caracas date.
fn days_from_civil(yyyymmdd: u32) -> i64 {
    let y = (yyyymmdd / 10_000) as i64;
    let m = ((yyyymmdd % 10_000) / 100) as i64;
    let d = (yyyymmdd % 100) as i64;

    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = if m > 2 { m - 3 } else { m + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Unix second at which a Caracas business day ends (spec review §3.2):
/// `(days + 1) * 86_400 + 4h`, i.e. 00:00 of the next Caracas day, zero grace.
fn caracas_day_end_unix(close_date: u32) -> i64 {
    (days_from_civil(close_date) + 1) * 86_400 + 4 * 3_600
}

/// `yyyymmdd` for a day number since the Unix epoch.
fn civil_date_from_days(days: i64) -> u32 {
    // Howard Hinnant's civil_from_days: pure integer calendar math.
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { year + 1 } else { year };

    (year as u32) * 10_000 + (month as u32) * 100 + day as u32
}

/// Fill in the identity of a freshly created `InventoryPosition`. Anchor runs
/// `init_if_needed` before the handler, so every path that loads the account —
/// including a pure refund — must stamp its owner, listing and bump instead of
/// leaving a zero-pubkey row behind (spec 005 F-06).
fn stamp_inventory(inv: &mut InventoryPosition, borrower: Pubkey, listing: Pubkey, bump: u8) {
    if inv.borrower == Pubkey::default() {
        inv.borrower = borrower;
        inv.listing = listing;
        inv.bump = bump;
    }
}

#[program]
pub mod fiapact {
    use super::*;

    /// Initialize the platform-wide `Config` PDA. Runs once per deployment.
    ///
    /// Signers: `authority` (the platform authority). It is the only account
    /// allowed to pause the platform or change its parameters, and it cannot
    /// move Pact funds.
    ///
    /// Pilot rule: `compliance_authority` is the ONLY account allowed to issue
    /// attestations (`register_merchant`, `register_funder`) and to freeze a
    /// line. `authority` and `compliance_authority` are separate roles.
    pub fn initialize_platform(
        ctx: Context<InitializePlatform>,
        compliance_authority: Pubkey,
        usdc_mint: Pubkey,
        global_pact_cap: u64,
        platform_fee_bps: u16,
        level_limits: [u64; 6],
    ) -> Result<()> {
        require!(platform_fee_bps <= 10_000, FiapactError::InvalidFeeBps);
        require!(
            compliance_authority != Pubkey::default(),
            FiapactError::InvalidPubkey
        );
        require!(usdc_mint != Pubkey::default(), FiapactError::InvalidPubkey);
        // A ladder that is not monotonic would silently lower a borrower's limit
        // on a level-up (spec 005 F-11): level 0 has no limit, level 1 must be
        // usable, and no level may cap below the previous one.
        require!(
            level_limits[0] == 0 && level_limits[1] > 0,
            FiapactError::InvalidLevelLimits
        );
        let mut previous_limit = 0u64;
        for limit in level_limits {
            require!(
                limit >= previous_limit,
                FiapactError::InvalidLevelLimits
            );
            previous_limit = limit;
        }

        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.compliance_authority = compliance_authority;
        config.usdc_mint = usdc_mint;
        config.paused = false;
        config.global_pact_cap = global_pact_cap;
        config.platform_fee_bps = platform_fee_bps;
        // Per-Pact limits per level (spec 002 §7.2). The ladder is an argument, the
        // program keeps no hardcoded money value.
        config.level_limits = level_limits;
        config.bump = ctx.bumps.config;

        emit!(ConfigInitialized {
            authority: config.authority,
            compliance_authority,
            usdc_mint,
            global_pact_cap,
            platform_fee_bps,
            at: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    /// Create the v5 `MarketConfig` PDA: the order windows, the global agent kill
    /// switch and the per-order line cap (spec 003 §5.1 and §7, G11).
    ///
    /// Signers: `authority`, which must be `Config.authority`.
    /// The windows are design values supplied by the caller; the program keeps no
    /// money or time constant of its own.
    pub fn initialize_market(
        ctx: Context<InitializeMarket>,
        ship_window_secs: i64,
        confirm_window_secs: i64,
        dispute_window_secs: i64,
        max_order_lines: u8,
    ) -> Result<()> {
        require!(
            max_order_lines >= 1 && max_order_lines <= MAX_ORDER_LINES,
            FiapactError::TooManyOrderLines
        );
        // These windows are immutable after creation, so a zero or negative value
        // would brick escrow, shipping and disputes forever (spec 005 F-11).
        require!(
            ship_window_secs > 0 && confirm_window_secs > 0 && dispute_window_secs > 0,
            FiapactError::InvalidWindow
        );

        let market = &mut ctx.accounts.market_config;
        market.ship_window_secs = ship_window_secs;
        market.confirm_window_secs = confirm_window_secs;
        market.dispute_window_secs = dispute_window_secs;
        market.agents_paused = false;
        market.max_order_lines = max_order_lines;
        market.bump = ctx.bumps.market_config;

        emit!(MarketInitialized {
            ship_window_secs,
            confirm_window_secs,
            dispute_window_secs,
            max_order_lines,
            at: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    /// Attest a supplier for the catalog (spec 003 §5.2 and §7 row 16, G12).
    ///
    /// Signers: `attestor`, restricted to `Config.compliance_authority`.
    /// Hashes only: the KYB file and the screening record never reach the chain.
    /// `settlement` is the account every later release may pay, so it is fixed here.
    pub fn register_supplier(
        ctx: Context<RegisterSupplier>,
        args: RegisterSupplierArgs,
    ) -> Result<()> {
        require!(
            args.supplier_owner != Pubkey::default(),
            FiapactError::InvalidPubkey
        );

        let now = Clock::get()?.unix_timestamp;
        require!(args.expires_at > now, FiapactError::InvalidExpiry);

        let attestor = ctx.accounts.attestor.key();
        // The settlement account is validated here, not taken on trust (spec
        // review §3.6.4): it must be this supplier's token account on the
        // platform mint, because every later release pays exactly this address.
        let settlement = ctx.accounts.settlement.key();

        let supplier = &mut ctx.accounts.supplier_profile;
        supplier.owner = args.supplier_owner;
        supplier.settlement = settlement;
        supplier.attestor = attestor;
        supplier.verification_hash = args.verification_hash;
        supplier.screening_hash = args.screening_hash;
        supplier.kyb_attested = true;
        supplier.category = args.category;
        supplier.status = SupplierStatus::Active;
        supplier.orders_released = 0;
        supplier.orders_refunded_not_shipped = 0;
        supplier.cancellations = 0;
        supplier.disputes_against = 0;
        supplier.disputes_lost = 0;
        supplier.listing_count = 0;
        supplier.expires_at = args.expires_at;
        supplier.bump = ctx.bumps.supplier_profile;

        emit!(SupplierRegistered {
            supplier: args.supplier_owner,
            category: args.category as u8,
            verification_hash: args.verification_hash,
            screening_hash: args.screening_hash,
            expires_at: args.expires_at,
            at: now,
        });

        Ok(())
    }

    /// Freeze, re-activate or offboard a supplier (spec 003 §7 row 17, G12).
    ///
    /// Signers: `Config.compliance_authority`. `Offboarded` is terminal for new
    /// orders; existing orders keep their own state machine.
    pub fn set_supplier_status(
        ctx: Context<SetSupplierStatus>,
        status: SupplierStatus,
        reason_code: u8,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let supplier = &mut ctx.accounts.supplier_profile;
        supplier.status = status;

        emit!(SupplierStatusChanged {
            supplier: supplier.owner,
            status: status as u8,
            reason_code,
            by: ctx.accounts.attestor.key(),
            at: now,
        });

        Ok(())
    }

    /// Publish one catalog listing (spec 003 §5.3 and §7 row 18, G13).
    ///
    /// Signers: the supplier owner. The listing index is the supplier's
    /// `listing_count`, so a supplier cannot choose or collide an index.
    pub fn create_listing(
        ctx: Context<CreateListing>,
        args: CreateListingArgs,
    ) -> Result<()> {
        require!(args.unit_price > 0, FiapactError::ZeroAmount);
        require!(args.qty_available > 0, FiapactError::ZeroAmount);
        require!(args.min_order_qty > 0, FiapactError::ZeroAmount);
        // A listing must be orderable the moment it is published: a minimum above
        // the available stock can never be met, and a zero lead time would put
        // `ship_by` in the past by the time escrow lands (spec 005 F-11).
        require!(
            args.min_order_qty <= args.qty_available,
            FiapactError::InsufficientListingQty
        );
        require!(args.lead_time_hours > 0, FiapactError::InvalidWindow);

        let now = Clock::get()?.unix_timestamp;
        let supplier = &ctx.accounts.supplier_profile;

        require!(supplier.kyb_attested, FiapactError::SupplierNotVerified);
        require!(supplier.expires_at > now, FiapactError::SupplierNotVerified);
        require!(
            supplier.status == SupplierStatus::Active,
            FiapactError::SupplierFrozen
        );

        let listing_key = ctx.accounts.listing.key();

        let listing = &mut ctx.accounts.listing;
        listing.supplier = supplier.owner;
        listing.sku_code = args.sku_code;
        listing.title_hash = args.title_hash;
        listing.unit = args.unit;
        listing.unit_price = args.unit_price;
        listing.qty_available = args.qty_available;
        listing.min_order_qty = args.min_order_qty;
        listing.lead_time_hours = args.lead_time_hours;
        listing.active = true;
        listing.version = 1;
        listing.bump = ctx.bumps.listing;

        let supplier = &mut ctx.accounts.supplier_profile;
        supplier.listing_count = supplier
            .listing_count
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        emit!(ListingCreated {
            listing: listing_key,
            supplier: supplier.owner,
            sku_code: args.sku_code,
            title_hash: args.title_hash,
            unit: args.unit as u8,
            unit_price: args.unit_price,
            qty_available: args.qty_available,
            at: now,
        });

        Ok(())
    }

    /// Issue the merchant KYB attestation: creates `MerchantProfile` and the
    /// attestation in one instruction.
    ///
    /// Signers: `attestor`, restricted to `Config.compliance_authority` for the
    /// pilot. No documents are stored: `verification_hash` is a salted SHA-256.
    ///
    /// The limit comes from `Config.level_limits[level]`, never from the attestor
    /// (spec review §3.1); `create_pact` enforces it together with the global cap.
    pub fn register_merchant(
        ctx: Context<RegisterMerchant>,
        args: RegisterMerchantArgs,
    ) -> Result<()> {
        require!(
            args.merchant_owner != Pubkey::default(),
            FiapactError::InvalidPubkey
        );
        require!(args.tier <= MAX_TIER, FiapactError::InvalidTier);

        let now = Clock::get()?.unix_timestamp;
        require!(args.expires_at > now, FiapactError::InvalidExpiry);

        let attestor = ctx.accounts.attestor.key();
        // A fresh borrower starts at level 1, and the limit comes from Config
        // (spec 002 §7.2), never from the attestor's opinion.
        let level: u8 = 1;
        let limit = ctx.accounts.config.level_limits[level as usize];

        let profile = &mut ctx.accounts.merchant_profile;
        profile.owner = args.merchant_owner;
        profile.attestor = attestor;
        profile.kind = args.kind;
        profile.verification = args.verification;
        profile.verification_hash = args.verification_hash;
        profile.kyc_attested = true;
        profile.income_source = args.income_source;
        profile.attested_income = args.attested_income;
        profile.repay_mode = args.repay_mode;
        profile.close_period = args.close_period;
        profile.tier = args.tier;
        profile.level = level;
        profile.limit = limit;
        profile.frozen = false;
        profile.locked = false;
        profile.expires_at = args.expires_at;
        profile.history_hash = [0u8; 32];
        profile.bump = ctx.bumps.merchant_profile;

        emit!(AttestationIssued {
            subject: args.merchant_owner,
            role: ROLE_MERCHANT,
            tier: args.tier,
            file_hash: args.verification_hash,
            expires_at: args.expires_at,
            attestor,
            cap_amount: limit,
            level,
            sanctioned: false,
            at: now,
        });

        Ok(())
    }

    /// Issue the funder KYC/AML attestation: creates `FunderProfile`.
    ///
    /// Signers: `attestor`, restricted to `Config.compliance_authority` for the
    /// pilot. Only hashes reach the chain: `kyc_hash` and `screening_hash`.
    ///
    /// A `true` sanctions verdict is recorded as-is and blocks funding later
    /// (`fund_pact` rejects a sanctioned funder with `ScreeningRejected`). The
    /// verdict is never silently dropped on the way in.
    pub fn register_funder(
        ctx: Context<RegisterFunder>,
        args: RegisterFunderArgs,
    ) -> Result<()> {
        require!(
            args.funder_owner != Pubkey::default(),
            FiapactError::InvalidPubkey
        );
        require!(args.tier <= MAX_TIER, FiapactError::InvalidTier);
        require!(args.limit_per_pact > 0, FiapactError::InvalidCap);

        let now = Clock::get()?.unix_timestamp;
        require!(args.expires_at > now, FiapactError::InvalidExpiry);

        let attestor = ctx.accounts.attestor.key();

        let profile = &mut ctx.accounts.funder_profile;
        profile.owner = args.funder_owner;
        profile.attestor = attestor;
        profile.kyc_hash = args.kyc_hash;
        profile.screening_hash = args.screening_hash;
        profile.tier = args.tier;
        profile.sanctioned = args.sanctioned;
        profile.limit_per_pact = args.limit_per_pact;
        profile.screened_at = args.screened_at;
        profile.expires_at = args.expires_at;
        profile.bump = ctx.bumps.funder_profile;

        emit!(AttestationIssued {
            subject: args.funder_owner,
            role: ROLE_FUNDER,
            tier: args.tier,
            file_hash: args.kyc_hash,
            expires_at: args.expires_at,
            attestor,
            cap_amount: args.limit_per_pact,
            level: 0,
            sanctioned: args.sanctioned,
            at: now,
        });

        Ok(())
    }

    /// Create a Pact for one closed order: invoice hash, supplier wallet,
    /// amount, term, discount, suggested level and grade.
    ///
    /// Signers: `merchant` (human who uploads the order).
    /// The terms are a PROPOSAL here. A human must confirm them before the Pact
    /// becomes fundable, and the level suggester (rules or AI) never signs.
    ///
    /// Also creates the escrow record and the program-derived token vault, so a
    /// Pact never depends on an externally created token account.
    pub fn create_pact(ctx: Context<CreatePact>, args: CreatePactArgs) -> Result<()> {
        let config = &ctx.accounts.config;
        let profile = &ctx.accounts.merchant_profile;
        let merchant = ctx.accounts.merchant.key();
        let now = Clock::get()?.unix_timestamp;

        require!(!config.paused, FiapactError::PlatformPaused);
        require!(profile.expires_at > now, FiapactError::MerchantNotVerified);
        require!(!profile.frozen, FiapactError::LineFrozen);
        require!(!profile.locked, FiapactError::LineLocked);
        // Only an attested borrower may draw (spec 002 §7.2).
        require!(profile.kyc_attested, FiapactError::MerchantNotVerified);
        require!(args.amount > 0, FiapactError::ZeroAmount);
        require!(args.supplier != merchant, FiapactError::WrongSupplier);

        // Per-Pact cap: this borrower's current level limit, bounded by the global
        // cap (spec 002 §7.2). `level_limits` is the single source of truth.
        let cap = core::cmp::min(profile.limit, config.global_pact_cap);
        require!(args.amount <= cap, FiapactError::CapExceeded);

        // Level is a proposal: never above the attested level (no self-upgrade)
        // and never above MAX_LEVEL.
        require!(
            args.level <= profile.level && args.level <= MAX_LEVEL,
            FiapactError::CapExceeded
        );

        // Spec review §3.4: installments are not on chain. A percent-of-income
        // borrower must send zeros; a fixed-installment borrower is rejected.
        match profile.repay_mode {
            RepayMode::PercentOfIncoming => require!(
                args.installment_amount == 0 && args.installment_every_days == 0,
                FiapactError::InstallmentModeMismatch
            ),
            RepayMode::FixedInstallments => {
                return Err(FiapactError::KindNotAllowed.into());
            }
        }

        require!(args.term_days > 0, FiapactError::InvalidTerm);
        require!(args.discount_bps <= 10_000, FiapactError::InvalidDiscountBps);
        require!(
            args.repay_bps
                .checked_add(config.platform_fee_bps)
                .map_or(false, |total| total <= 10_000),
            FiapactError::InvalidRepayTerms
        );

        let pact_key = ctx.accounts.pact.key();

        let pact = &mut ctx.accounts.pact;
        pact.pact_id = args.pact_id;
        pact.merchant = merchant;
        // No funder until fund_pact. One funder per Pact on this build.
        pact.funder = Pubkey::default();
        pact.supplier = args.supplier;
        pact.invoice_hash = args.invoice_hash;
        pact.amount = args.amount;
        pact.term_days = args.term_days;
        pact.discount_bps = args.discount_bps;
        pact.repay_bps = args.repay_bps;
        pact.purpose_kind = args.purpose_kind;
        pact.installment_amount = args.installment_amount;
        pact.installment_every_days = args.installment_every_days;
        pact.level = args.level;
        pact.grade = args.grade;
        pact.state = PactState::Draft;
        pact.created_at = now;
        pact.funded_at = 0;
        pact.closed_at = 0;
        pact.terms_attestor = args.terms_attestor;
        // First sale of this Pact must use nonce 1.
        pact.next_sale_nonce = 1;
        pact.bump = ctx.bumps.pact;

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.pact = pact_key;
        escrow.mint = config.usdc_mint;
        escrow.deposited = 0;
        escrow.released_to_supplier = 0;
        escrow.repaid = 0;
        // Nothing is reserved by rail-B until an off-chain sale is recorded.
        escrow.pending_repayment = 0;
        // Outstanding stays zero until the funder deposits: the platform is not
        // on the hook for a Draft or Listed Pact.
        escrow.outstanding = 0;
        escrow.bump = ctx.bumps.pact_escrow;

        emit!(PactCreated {
            pact: pact_key,
            pact_id: args.pact_id,
            merchant,
            supplier: args.supplier,
            invoice_hash: args.invoice_hash,
            amount: args.amount,
            term_days: args.term_days,
            discount_bps: args.discount_bps,
            repay_bps: args.repay_bps,
            level: args.level,
            purpose_kind: args.purpose_kind as u8,
            at: now,
        });

        Ok(())
    }

    pub fn create_order(ctx: Context<CreateOrder>, qty: u32) -> Result<()> {
        let config = &ctx.accounts.config;
        let market = &ctx.accounts.market_config;
        let now = Clock::get()?.unix_timestamp;
        let merchant = ctx.accounts.merchant.key();

        require!(!config.paused, FiapactError::PlatformPaused);
        // The MVP catalog is single-line (spec review §3.5): any other
        // configured width is a configuration defect, never a silent truncation.
        require!(
            market.max_order_lines == MAX_ORDER_LINES,
            FiapactError::TooManyOrderLines
        );

        let profile = &ctx.accounts.merchant_profile;
        require!(profile.owner == merchant, FiapactError::MerchantNotVerified);
        require!(profile.expires_at > now, FiapactError::MerchantNotVerified);
        require!(profile.kyc_attested, FiapactError::MerchantNotVerified);
        require!(!profile.frozen, FiapactError::LineFrozen);
        require!(!profile.locked, FiapactError::LineLocked);

        let pact = &ctx.accounts.pact;
        require!(
            pact.purpose_kind == PurposeKind::CatalogOrder,
            FiapactError::PurposeNotAllowed
        );
        // A catalog Pact is linked exactly once, and only while it is a Draft:
        // an unlinked Pact can never be confirmed, listed or funded.
        require!(pact.state == PactState::Draft, FiapactError::InvalidPactState);
        require!(pact.order.is_none(), FiapactError::OrderAlreadyLinked);

        let supplier = &ctx.accounts.supplier_profile;
        // Buying from yourself is not a market transaction.
        require!(supplier.owner != merchant, FiapactError::SelfDealing);
        require!(
            pact.supplier == supplier.owner,
            FiapactError::WrongSupplier
        );
        require!(supplier.kyb_attested, FiapactError::SupplierNotVerified);
        require!(supplier.expires_at > now, FiapactError::SupplierNotVerified);
        require!(
            supplier.status == SupplierStatus::Active,
            FiapactError::SupplierFrozen
        );

        let listing = &ctx.accounts.listing;
        require!(
            listing.supplier == supplier.owner,
            FiapactError::ListingSupplierMismatch
        );
        require!(listing.active, FiapactError::ListingInactive);
        require!(qty > 0, FiapactError::ZeroAmount);
        require!(
            qty >= listing.min_order_qty,
            FiapactError::BelowMinOrderQty
        );
        require!(
            listing.qty_available >= qty,
            FiapactError::InsufficientListingQty
        );

        let unit_price = listing.unit_price;
        let total = (qty as u128)
            .checked_mul(unit_price as u128)
            .and_then(|t| u64::try_from(t).ok())
            .ok_or(FiapactError::MathOverflow)?;

        // The Pact is the funding commitment, so the order must fit both the
        // borrower's level limit and the global cap, and match it to the unit.
        let cap = core::cmp::min(profile.limit, config.global_pact_cap);
        require!(total > 0 && total <= cap, FiapactError::CapExceeded);
        require!(pact.amount == total, FiapactError::OrderTotalMismatch);

        let lines_hash = order_lines_hash(
            listing.key(),
            listing.version,
            qty,
            unit_price,
        );
        // The Pact hash commits to this exact line: the tracker is funded against
        // a hash a human can rebuild from the order bytes.
        require!(
            pact.invoice_hash == lines_hash,
            FiapactError::OrderHashMismatch
        );

        let order_key = ctx.accounts.purchase_order.key();
        let listing_key = listing.key();
        let listing_version = listing.version;
        let pact_key = pact.key();
        let supplier_key = supplier.owner;
        let supplier_settlement = supplier.settlement;
        let po_index = profile.po_count;
        // The money can only ever come from, and go back to, this Pact's vault.
        let source_vault = Pubkey::find_program_address(
            &[b"pact-vault", pact_key.as_ref()],
            ctx.program_id,
        )
        .0;

        let order = &mut ctx.accounts.purchase_order;
        order.merchant = merchant;
        order.supplier = supplier_key;
        order.supplier_settlement = supplier_settlement;
        order.pact = Some(pact_key);
        order.origin = OrderOrigin::Borrower;
        order.source_vault = source_vault;
        order.listing = listing_key;
        order.listing_version = listing_version;
        order.qty = qty;
        order.unit_price = unit_price;
        order.lines_hash = lines_hash;
        order.total = total;
        order.state = OrderState::Draft;
        order.created_at = now;
        order.escrowed_at = 0;
        order.shipped_at = 0;
        order.closed_at = 0;
        order.ship_by = 0;
        order.confirm_by = 0;
        order.shipment_hash = [0u8; 32];
        order.evidence_hash = [0u8; 32];
        order.released_amount = 0;
        order.refunded_amount = 0;
        order.released_by_confirmation = false;
        order.po_index = po_index;
        order.dispute = DisputeRecord::UNSET;
        order.bump = ctx.bumps.purchase_order;
        order.vault_bump = ctx.bumps.order_vault;

        let listing = &mut ctx.accounts.listing;
        listing.qty_available = listing
            .qty_available
            .checked_sub(qty)
            .ok_or(FiapactError::InsufficientListingQty)?;

        let profile = &mut ctx.accounts.merchant_profile;
        profile.po_count = profile
            .po_count
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        let pact = &mut ctx.accounts.pact;
        pact.order = Some(order_key);

        emit!(OrderPlaced {
            order: order_key,
            merchant,
            supplier: supplier_key,
            pact: Some(pact_key),
            listing: listing_key,
            listing_version,
            qty,
            unit_price,
            total,
            lines_hash,
            origin: OrderOrigin::Borrower as u8,
            at: now,
        });

        Ok(())
    }

    /// Confirm the proposed terms, the human step between `Draft` and `Listed`.
    ///
    /// Signers: `Pact.terms_attestor`, which for the pilot must also be
    /// `Config.compliance_authority`. The transition is one way: a Pact in any
    /// state other than `Draft` is rejected, and there is no un-confirm.
    pub fn confirm_terms(ctx: Context<ConfirmTerms>) -> Result<()> {
        let pact = &mut ctx.accounts.pact;
        require!(
            pact.state == PactState::Draft,
            FiapactError::InvalidPactState
        );
        // A catalog Pact is confirmed only after its order exists (spec review
        // §3.5): an unlinked catalog Pact could otherwise be listed and funded
        // with nothing behind the hash.
        if pact.purpose_kind == PurposeKind::CatalogOrder {
            require!(pact.order.is_some(), FiapactError::InvalidPactState);
        }

        pact.state = PactState::Listed;

        emit!(TermsConfirmed {
            pact: pact.key(),
            terms_attestor: ctx.accounts.attestor.key(),
            at: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    /// One named, verified funder deposits devnet USDC into this Pact's escrow.
    ///
    /// Signers: `funder`.
    /// Rule for this weekend: one funder <-> one Pact, and the funding is full:
    /// the amount must equal `Pact.amount` exactly. Multi-funder is phase 2 and
    /// needs a licensed partner, so it is NOT implemented here.
    ///
    /// At funding the escrow `outstanding` becomes the funder obligation,
    /// principal plus the fixed factoring fee embedded in the Pact terms
    /// (`amount + floor(amount * discount_bps / 10_000)`). It is a credit cost,
    /// not yield.
    pub fn fund_pact(ctx: Context<FundPact>, amount: u64) -> Result<()> {
        let config = &ctx.accounts.config;
        let profile = &ctx.accounts.funder_profile;
        let now = Clock::get()?.unix_timestamp;

        require!(!config.paused, FiapactError::PlatformPaused);
        require!(!profile.sanctioned, FiapactError::ScreeningRejected);
        require!(profile.expires_at > now, FiapactError::FunderNotVerified);

        let pact = &ctx.accounts.pact;
        require!(
            pact.state == PactState::Listed,
            FiapactError::InvalidPactState
        );

        // MVP is full funding of one Pact by one funder.
        require!(
            amount == pact.amount && amount > 0,
            FiapactError::InvalidFundingAmount
        );
        require!(amount <= profile.limit_per_pact, FiapactError::CapExceeded);

        // The escrow record must belong to this Pact and this mint.
        require!(
            ctx.accounts.pact_escrow.pact == pact.key(),
            FiapactError::InvalidPactState
        );
        require!(
            ctx.accounts.pact_escrow.mint == ctx.accounts.usdc_mint.key(),
            FiapactError::WrongMint
        );

        // Funder obligation = principal + fixed factoring fee, in checked math.
        let fee = (amount as u128)
            .checked_mul(pact.discount_bps as u128)
            .ok_or(FiapactError::MathOverflow)?
            / 10_000;
        let total = (amount as u128)
            .checked_add(fee)
            .ok_or(FiapactError::MathOverflow)?;
        let outstanding = u64::try_from(total).map_err(|_| FiapactError::MathOverflow)?;

        token::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.funder_ata.to_account_info(),
                    mint: ctx.accounts.usdc_mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.funder.to_account_info(),
                },
            ),
            amount,
            ctx.accounts.usdc_mint.decimals,
        )?;

        let pact_key = pact.key();
        let funder = ctx.accounts.funder.key();

        let pact = &mut ctx.accounts.pact;
        pact.funder = funder;
        pact.funded_at = now;
        pact.state = PactState::Funded;

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.deposited = amount;
        escrow.outstanding = outstanding;

        emit!(PactFunded {
            pact: pact_key,
            funder,
            amount,
            at: now,
        });

        Ok(())
    }

    /// Release the escrow to the supplier wallet declared in the Pact.
    ///
    /// Signers: the Pact `funder`, or `Config.authority` as a fallback operator.
    /// This is the disbursement proof the demo shows: the transfer pays exactly
    /// `Pact.amount` to `Pact.supplier`, signed by the vault-authority PDA. The
    /// merchant is not in this account list at all and can never receive it.
    pub fn pay_supplier(ctx: Context<PaySupplier>) -> Result<()> {
        let config = &ctx.accounts.config;
        let now = Clock::get()?.unix_timestamp;

        let pact = &ctx.accounts.pact;
        require!(
            pact.state == PactState::Funded,
            FiapactError::InvalidPactState
        );
        // A catalog Pact is disbursed only through its order escrow, so the
        // borrower keeps the delivery confirmation as the release gate.
        require!(
            pact.purpose_kind != PurposeKind::CatalogOrder,
            FiapactError::UseOrderEscrow
        );
        // Defense in depth: create_pact already rejects supplier == merchant.
        require!(pact.supplier != pact.merchant, FiapactError::WrongSupplier);
        require!(
            ctx.accounts.supplier.key() == pact.supplier,
            FiapactError::WrongSupplier
        );
        require!(
            ctx.accounts.vault.amount >= pact.amount,
            FiapactError::InsufficientEscrow
        );
        require!(
            ctx.accounts.pact_escrow.pact == pact.key()
                && ctx.accounts.pact_escrow.mint == config.usdc_mint,
            FiapactError::WrongMint
        );

        let pact_key = pact.key();
        let amount = pact.amount;
        let supplier = pact.supplier;

        let bump = [ctx.bumps.vault_authority];
        let seeds: &[&[u8]] = &[b"pact-authority".as_ref(), pact_key.as_ref(), &bump[..]];

        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.usdc_mint.to_account_info(),
                    to: ctx.accounts.supplier_ata.to_account_info(),
                    authority: ctx.accounts.vault_authority.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.usdc_mint.decimals,
        )?;

        let pact = &mut ctx.accounts.pact;
        pact.state = PactState::SupplierPaid;

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.released_to_supplier = escrow
            .released_to_supplier
            .checked_add(amount)
            .ok_or(FiapactError::MathOverflow)?;

        emit!(SupplierPaid {
            pact: pact_key,
            supplier,
            amount,
            at: now,
        });

        Ok(())
    }

    /// Rail A: split one Solana Pay sale atomically (funder share + platform
    /// fee + merchant remainder) in the SAME transaction as the customer pays.
    ///
    /// Signers: `payer` (the customer at the counter).
    /// The nonce makes the receipt unique: if the SaleReceipt PDA exists, that
    /// nonce is already burned and the instruction fails.
    pub fn repay_split(ctx: Context<RepaySplit>, args: RepaySplitArgs) -> Result<()> {
        let config = &ctx.accounts.config;
        let pact = &ctx.accounts.pact;
        let escrow = &ctx.accounts.pact_escrow;
        let now = Clock::get()?.unix_timestamp;

        require!(args.amount > 0, FiapactError::ZeroAmount);
        // A frozen line still accepts incoming cashflow: freezing must never make
        // it rational to hide a sale. It only blocks new draws.
        require!(
            matches!(
                pact.state,
                PactState::SupplierPaid | PactState::Repaying | PactState::Frozen
            ),
            FiapactError::InvalidPactState
        );
        // Exactly the expected nonce, checked before anything is created.
        require!(
            args.nonce == pact.next_sale_nonce,
            FiapactError::SaleNonceOutOfOrder
        );
        require!(escrow.pact == pact.key(), FiapactError::InvalidPactState);
        require!(
            escrow.mint == ctx.accounts.usdc_mint.key(),
            FiapactError::WrongMint
        );

        // Funder share: requested basis points, capped by the obligation that is
        // not already reserved by unsettled rail-B sales.
        let requested = u64::try_from(
            (args.amount as u128)
                .checked_mul(pact.repay_bps as u128)
                .ok_or(FiapactError::MathOverflow)?
                / 10_000,
        )
        .map_err(|_| FiapactError::MathOverflow)?;
        let available = escrow
            .outstanding
            .checked_sub(escrow.pending_repayment)
            .ok_or(FiapactError::MathOverflow)?;
        let to_funder = core::cmp::min(requested, available);

        let fee = u64::try_from(
            (args.amount as u128)
                .checked_mul(config.platform_fee_bps as u128)
                .ok_or(FiapactError::MathOverflow)?
                / 10_000,
        )
        .map_err(|_| FiapactError::MathOverflow)?;

        // `repay_bps + platform_fee_bps <= 10_000` is enforced at create_pact, so
        // this subtraction cannot underflow; checked anyway, never assumed.
        let to_merchant = args
            .amount
            .checked_sub(to_funder)
            .and_then(|rest| rest.checked_sub(fee))
            .ok_or(FiapactError::MathOverflow)?;

        let decimals = ctx.accounts.usdc_mint.decimals;
        let token_program = ctx.accounts.token_program.key();

        // All three legs leave from the customer in the same instruction, so the
        // split is atomic: either every non-zero leg lands or none does.
        if to_funder > 0 {
            token::transfer_checked(
                CpiContext::new(
                    token_program,
                    TransferChecked {
                        from: ctx.accounts.payer_ata.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.funder_ata.to_account_info(),
                        authority: ctx.accounts.payer.to_account_info(),
                    },
                ),
                to_funder,
                decimals,
            )?;
        }

        if fee > 0 {
            token::transfer_checked(
                CpiContext::new(
                    token_program,
                    TransferChecked {
                        from: ctx.accounts.payer_ata.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.fee_vault.to_account_info(),
                        authority: ctx.accounts.payer.to_account_info(),
                    },
                ),
                fee,
                decimals,
            )?;
        }

        if to_merchant > 0 {
            token::transfer_checked(
                CpiContext::new(
                    token_program,
                    TransferChecked {
                        from: ctx.accounts.payer_ata.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.merchant_ata.to_account_info(),
                        authority: ctx.accounts.payer.to_account_info(),
                    },
                ),
                to_merchant,
                decimals,
            )?;
        }

        let pact_key = pact.key();
        let nonce = args.nonce;
        let outstanding_after = escrow
            .outstanding
            .checked_sub(to_funder)
            .ok_or(FiapactError::MathOverflow)?;

        let pact = &mut ctx.accounts.pact;
        pact.next_sale_nonce = pact
            .next_sale_nonce
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;
        // `Frozen` is never lifted by a repayment: only the officer's marker can
        // change, and there is no unfreeze instruction in this MVP. A fully
        // settled obligation is terminal and true, so it does become `Repaid`.
        pact.state = if outstanding_after == 0 {
            PactState::Repaid
        } else if pact.state == PactState::Frozen {
            PactState::Frozen
        } else {
            PactState::Repaying
        };
        if outstanding_after == 0 {
            pact.closed_at = now;
        }

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.repaid = escrow
            .repaid
            .checked_add(to_funder)
            .ok_or(FiapactError::MathOverflow)?;
        escrow.outstanding = outstanding_after;

        let receipt = &mut ctx.accounts.sale_receipt;
        receipt.pact = pact_key;
        receipt.nonce = nonce;
        receipt.amount = args.amount;
        receipt.method = SaleMethod::SolanaPay;
        receipt.repay_amount = to_funder;
        receipt.fee_amount = fee;
        receipt.recorded_at = now;
        receipt.bump = ctx.bumps.sale_receipt;

        emit!(SaleSplit {
            pact: pact_key,
            nonce,
            amount: args.amount,
            method: SaleMethod::SolanaPay as u8,
            to_funder,
            fee,
            to_merchant,
            outstanding_after,
            at: now,
        });

        Ok(())
    }

    /// Record one Pago Movil or cash sale into its business date.
    ///
    /// Signers: `merchant`. Rail B does **not** move tokens: the cash already
    /// reached the merchant off chain. What happens here is obligation booking —
    /// the funder share is reserved in `PactEscrow.pending_repayment` and settled
    /// later by `daily_close`, so the same obligation can never be promised twice.
    ///
    /// Sales may only be recorded into the **current** Caracas business date
    /// (UTC-4). A past close may still be settled late, but a sale cannot be
    /// backdated and a future date cannot be pre-filled.
    pub fn record_offchain_sale(
        ctx: Context<RecordOffchainSale>,
        args: RecordOffchainSaleArgs,
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        let pact = &ctx.accounts.pact;
        let escrow = &ctx.accounts.pact_escrow;
        let now = Clock::get()?.unix_timestamp;

        // Rail B is money already in hand: Pago Movil, cash or an incoming bank
        // transfer. Never the on-chain rail.
        require!(
            matches!(
                args.method,
                SaleMethod::PagoMovil | SaleMethod::Cash | SaleMethod::BankTransfer
            ),
            FiapactError::InvalidSaleMethod
        );
        require!(args.amount > 0, FiapactError::ZeroAmount);
        // Rail B is daily-only on chain (spec review §3.2): the weekly close is
        // UI copy, never a ledger rule, so an entry may only land in today's
        // Caracas business date.
        require!(
            args.close_date == caracas_business_date(now),
            FiapactError::WrongCloseDate
        );
        require!(
            matches!(
                pact.state,
                PactState::SupplierPaid | PactState::Repaying | PactState::Frozen
            ),
            FiapactError::InvalidPactState
        );
        require!(
            args.nonce == pact.next_sale_nonce,
            FiapactError::SaleNonceOutOfOrder
        );
        require!(escrow.pact == pact.key(), FiapactError::InvalidPactState);
        require!(escrow.mint == config.usdc_mint, FiapactError::WrongMint);

        // Same split as rail A: floored basis points, funder share capped by the
        // obligation that no other sale has reserved yet.
        let requested = u64::try_from(
            (args.amount as u128)
                .checked_mul(pact.repay_bps as u128)
                .ok_or(FiapactError::MathOverflow)?
                / 10_000,
        )
        .map_err(|_| FiapactError::MathOverflow)?;
        let available = escrow
            .outstanding
            .checked_sub(escrow.pending_repayment)
            .ok_or(FiapactError::MathOverflow)?;
        let to_funder = core::cmp::min(requested, available);

        let fee = u64::try_from(
            (args.amount as u128)
                .checked_mul(config.platform_fee_bps as u128)
                .ok_or(FiapactError::MathOverflow)?
                / 10_000,
        )
        .map_err(|_| FiapactError::MathOverflow)?;

        // The merchant remainder stays with the merchant: nothing is transferred
        // here, but the accrual must still add up exactly.
        let _merchant_remainder = args
            .amount
            .checked_sub(to_funder)
            .and_then(|rest| rest.checked_sub(fee))
            .ok_or(FiapactError::MathOverflow)?;

        let pact_key = pact.key();
        let nonce = args.nonce;
        let close_date = args.close_date;

        let close = &mut ctx.accounts.daily_close;
        if close.pact == Pubkey::default() {
            // First rail-B sale of this business date: the account was just
            // created by `init_if_needed` and its data is still zeroed.
            close.pact = pact_key;
            close.close_date = close_date;
            close.pending_amount = 0;
            close.pending_funder_amount = 0;
            close.pending_fee_amount = 0;
            close.settled_amount = 0;
            close.state = CloseState::Open;
            close.sale_count = 0;
            close.opened_at = now;
            close.settled_at = 0;
            close.bump = ctx.bumps.daily_close;
        } else {
            require!(
                close.state == CloseState::Open,
                FiapactError::CloseAlreadySettled
            );
        }

        close.pending_amount = close
            .pending_amount
            .checked_add(args.amount)
            .ok_or(FiapactError::MathOverflow)?;
        close.pending_funder_amount = close
            .pending_funder_amount
            .checked_add(to_funder)
            .ok_or(FiapactError::MathOverflow)?;
        close.pending_fee_amount = close
            .pending_fee_amount
            .checked_add(fee)
            .ok_or(FiapactError::MathOverflow)?;
        close.sale_count = close
            .sale_count
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        let contract = &mut ctx.accounts.pact;
        contract.next_sale_nonce = contract
            .next_sale_nonce
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.pending_repayment = escrow
            .pending_repayment
            .checked_add(to_funder)
            .ok_or(FiapactError::MathOverflow)?;

        let receipt = &mut ctx.accounts.sale_receipt;
        receipt.pact = pact_key;
        receipt.nonce = nonce;
        receipt.amount = args.amount;
        receipt.method = args.method;
        receipt.repay_amount = to_funder;
        receipt.fee_amount = fee;
        receipt.recorded_at = now;
        receipt.bump = ctx.bumps.sale_receipt;

        emit!(SaleRecorded {
            pact: pact_key,
            nonce,
            close_date,
            amount: args.amount,
            method: args.method as u8,
            to_funder,
            fee,
            at: now,
        });

        Ok(())
    }

    /// Close one business day (America/Caracas): settle what rail B reserved.
    ///
    /// Signers: `merchant`. There is **no settlement-amount argument** on
    /// purpose: the instruction transfers exactly what the recorded sales
    /// reserved, so the caller cannot underpay, overpay or choose a number. The
    /// merchant remainder is not transferred — that cash already reached the
    /// merchant off chain.
    ///
    /// If the transfer fails (insufficient balance) the whole transaction
    /// reverts and the close stays `Open`: Solana has no cron, so an overdue
    /// close is a human process, not a magic timer.
    pub fn daily_close(ctx: Context<DailyCloseCtx>, close_date: u32) -> Result<()> {
        let config = &ctx.accounts.config;
        let now = Clock::get()?.unix_timestamp;

        let pact = &ctx.accounts.pact;
        require!(
            matches!(
                pact.state,
                PactState::SupplierPaid | PactState::Repaying | PactState::Frozen
            ),
            FiapactError::InvalidPactState
        );

        let close = &ctx.accounts.daily_close;
        require!(
            close.close_date == close_date && close.pact == pact.key(),
            FiapactError::WrongCloseDate
        );
        require!(
            close.state == CloseState::Open,
            FiapactError::CloseAlreadySettled
        );

        let escrow = &ctx.accounts.pact_escrow;
        require!(escrow.pact == pact.key(), FiapactError::InvalidPactState);
        require!(escrow.mint == config.usdc_mint, FiapactError::WrongMint);

        let gross = close.pending_amount;
        let to_funder = close.pending_funder_amount;
        let fee = close.pending_fee_amount;
        let settled_amount = to_funder
            .checked_add(fee)
            .ok_or(FiapactError::MathOverflow)?;

        let decimals = ctx.accounts.usdc_mint.decimals;
        let token_program = ctx.accounts.token_program.key();

        // Exactly the reserved amounts, from the merchant's own token account.
        if to_funder > 0 {
            token::transfer_checked(
                CpiContext::new(
                    token_program,
                    TransferChecked {
                        from: ctx.accounts.merchant_ata.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.funder_ata.to_account_info(),
                        authority: ctx.accounts.merchant.to_account_info(),
                    },
                ),
                to_funder,
                decimals,
            )?;
        }

        if fee > 0 {
            token::transfer_checked(
                CpiContext::new(
                    token_program,
                    TransferChecked {
                        from: ctx.accounts.merchant_ata.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.fee_vault.to_account_info(),
                        authority: ctx.accounts.merchant.to_account_info(),
                    },
                ),
                fee,
                decimals,
            )?;
        }

        let pact_key = pact.key();
        let outstanding_after = escrow
            .outstanding
            .checked_sub(to_funder)
            .ok_or(FiapactError::MathOverflow)?;
        let pending_after = escrow
            .pending_repayment
            .checked_sub(to_funder)
            .ok_or(FiapactError::MathOverflow)?;

        let contract = &mut ctx.accounts.pact;
        // A frozen line is never unfrozen by a settlement; only a fully settled
        // obligation becomes `Repaid`, because that fact is terminal and true.
        contract.state = if outstanding_after == 0 {
            PactState::Repaid
        } else if contract.state == PactState::Frozen {
            PactState::Frozen
        } else {
            PactState::Repaying
        };
        if outstanding_after == 0 {
            contract.closed_at = now;
        }

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.repaid = escrow
            .repaid
            .checked_add(to_funder)
            .ok_or(FiapactError::MathOverflow)?;
        escrow.outstanding = outstanding_after;
        escrow.pending_repayment = pending_after;

        let close = &mut ctx.accounts.daily_close;
        close.settled_amount = settled_amount;
        close.state = CloseState::Settled;
        close.settled_at = now;
        // Spec review §3.2: on-time is decided here, inside the close's own
        // Caracas day, with zero grace. `late_payments` and the freeze stay in
        // evaluate_pact so this account list does not change.
        let on_time = now <= caracas_day_end_unix(close.close_date);
        close.on_time = on_time;

        // A late settle is still late (spec review §3.2): the Pact keeps the
        // mark forever, so `evaluate_pact` can never credit this close as
        // on-time. The freeze and `late_payments` stay in `evaluate_pact`.
        if !on_time {
            contract.has_late_close = true;
        }

        emit!(DayClosed {
            pact: pact_key,
            close_date,
            pending_amount: gross,
            pending_funder_amount: to_funder,
            pending_fee_amount: fee,
            settled_amount,
            state: CloseState::Settled as u8,
            on_time,
            at: now,
        });

        Ok(())
    }

    /// Evaluate a Pact against its on-chain history, permissionlessly
    /// (spec review §3.2). Deterministic and idempotent: a second call on the
    /// same facts changes nothing.
    ///
    /// Case A: an open close past its Caracas day freezes the line.
    /// Case B: a terminal `Repaid` Pact is scored once.
    /// Case C: a terminal `Defaulted` Pact downgrades and locks.
    /// Case D: anything else is a strict no-op.
    pub fn evaluate_pact(ctx: Context<EvaluatePact>) -> Result<()> {
        let config = &ctx.accounts.config;
        let now = Clock::get()?.unix_timestamp;
        let merchant = ctx.accounts.merchant_profile.owner;
        let pact_key = ctx.accounts.pact.key();

        // ---- Case A: unsettled close past its deadline -----------------------
        let overdue = match ctx.accounts.daily_close.as_ref() {
            Some(close) => {
                require!(close.pact == pact_key, FiapactError::InvalidPactState);
                close.state == CloseState::Open
                    && now > caracas_day_end_unix(close.close_date)
                    && matches!(
                        ctx.accounts.pact.state,
                        PactState::SupplierPaid | PactState::Repaying | PactState::Frozen
                    )
            }
            None => false,
        };
        if overdue {
            if let Some(close) = ctx.accounts.daily_close.as_mut() {
                close.state = CloseState::Overdue;
            }
            let pact = &mut ctx.accounts.pact;
            pact.has_late_close = true;
            pact.state = PactState::Frozen;

            let profile = &mut ctx.accounts.merchant_profile;
            profile.frozen = true;
            profile.late_payments = profile
                .late_payments
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;

            // `by` is the default pubkey: nobody signed this, the deadline did.
            emit!(LineFrozen {
                merchant,
                pact: Some(pact_key),
                reason_code: 0,
                by: Pubkey::default(),
                at: now,
            });
            emit!(PactEvaluated {
                pact: pact_key,
                merchant,
                at: now,
            });
            return Ok(());
        }

        // ---- Case B: terminal Repaid, scored exactly once --------------------
        if ctx.accounts.pact.state == PactState::Repaid && !ctx.accounts.pact.evaluated {
            let catalog = ctx.accounts.pact.purpose_kind == PurposeKind::CatalogOrder;
            let has_late_close = ctx.accounts.pact.has_late_close;

            // A catalog Pact earns its level-up only when the borrower itself
            // confirmed the delivery of the linked order and did not lose a
            // dispute (spec review §3.2 and §3.5). Any other catalog history,
            // including a missing order account, fails closed: no credit is
            // better than a credit the audit page cannot justify.
            let catalog_credit = if catalog {
                match (ctx.accounts.purchase_order.as_ref(), ctx.accounts.pact.order) {
                    (Some(order), Some(linked)) if order.key() == linked => {
                        order.state == OrderState::Released
                            && order.released_by_confirmation
                            && (order.dispute.opened_by == 0 || order.dispute.supplier_bps == 0)
                    }
                    _ => false,
                }
            } else {
                true
            };
            let eligible = !has_late_close && catalog_credit;

            let previous_level = ctx.accounts.merchant_profile.level;
            {
                let pact = &mut ctx.accounts.pact;
                pact.evaluated = true;
            }
            let profile = &mut ctx.accounts.merchant_profile;
            profile.closed_pacts = profile
                .closed_pacts
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;

            if eligible {
                profile.on_time_payments = profile
                    .on_time_payments
                    .checked_add(1)
                    .ok_or(FiapactError::MathOverflow)?;
                if catalog {
                    profile.confirmed_deliveries = profile
                        .confirmed_deliveries
                        .checked_add(1)
                        .ok_or(FiapactError::MathOverflow)?;
                }
                if !profile.frozen && !profile.locked && profile.level < MAX_LEVEL {
                    profile.level = profile
                        .level
                        .checked_add(1)
                        .ok_or(FiapactError::MathOverflow)?;
                    profile.limit = config.level_limits[profile.level as usize];
                    emit!(LevelChanged {
                        merchant,
                        previous_level,
                        new_level: profile.level,
                        limit: profile.limit,
                        at: now,
                    });
                }
            } else if has_late_close {
                // A late close freezes the line. Case A may already have counted
                // it and frozen it, and a second count would be a false record.
                if !profile.frozen {
                    profile.late_payments = profile
                        .late_payments
                        .checked_add(1)
                        .ok_or(FiapactError::MathOverflow)?;
                }
                profile.frozen = true;
            }

            emit!(PactEvaluated {
                pact: pact_key,
                merchant,
                at: now,
            });
            return Ok(());
        }

        // ---- Case C: terminal Defaulted, downgrade and lock ------------------
        if ctx.accounts.pact.state == PactState::Defaulted && !ctx.accounts.pact.evaluated {
            let previous_level = ctx.accounts.merchant_profile.level;
            {
                let pact = &mut ctx.accounts.pact;
                pact.evaluated = true;
            }
            let profile = &mut ctx.accounts.merchant_profile;
            profile.defaults = profile
                .defaults
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;
            profile.locked = true;
            profile.level = profile.level.saturating_sub(1);
            profile.limit = config.level_limits[profile.level as usize];

            emit!(LineLocked { merchant, at: now });
            emit!(PactEvaluated {
                pact: pact_key,
                merchant,
                at: now,
            });
            if profile.level != previous_level {
                emit!(LevelChanged {
                    merchant,
                    previous_level,
                    new_level: profile.level,
                    limit: profile.limit,
                    at: now,
                });
            }
            return Ok(());
        }

        // ---- Case D: strict no-op -------------------------------------------
        Ok(())
    }

    /// Move the funded Pact escrow into the order vault (spec 003 §5.4, spec
    /// review §3.5 item 5).
    ///
    /// Signers: nobody. This is deliberately permissionless (spec 005 F-01): the
    /// funder can bundle `fund_pact` and `escrow_order` in one transaction, and a
    /// silent borrower can never park funder money in the Pact vault, because once
    /// the money is in the order vault the ship window and the refund path apply.
    /// The state machine alone decides, and only a Funded Pact for a Draft order
    /// of that same Pact is accepted.
    pub fn escrow_order(ctx: Context<EscrowOrder>) -> Result<()> {
        let market = &ctx.accounts.market_config;
        let now = Clock::get()?.unix_timestamp;

        let pact = &ctx.accounts.pact;
        require!(pact.state == PactState::Funded, FiapactError::InvalidPactState);

        let order = &ctx.accounts.purchase_order;
        require!(order.state == OrderState::Draft, FiapactError::WrongOrderState);
        require!(
            order.pact == Some(pact.key()),
            FiapactError::InvalidPactState
        );
        require!(order.total > 0, FiapactError::ZeroAmount);
        require!(market.ship_window_secs > 0, FiapactError::InvalidWindow);

        let listing = &ctx.accounts.listing;
        // The ship deadline is the shorter of what the supplier promised and what
        // the market allows: a long lead time never extends the window.
        let lead_secs = (listing.lead_time_hours as i64)
            .checked_mul(3_600)
            .ok_or(FiapactError::MathOverflow)?;
        let ship_by = now
            .checked_add(core::cmp::min(lead_secs, market.ship_window_secs))
            .ok_or(FiapactError::MathOverflow)?;

        let order_key = order.key();
        let pact_key = pact.key();
        let amount = order.total;

        let bump = [ctx.bumps.pact_vault_authority];
        let seeds: &[&[u8]] = &[b"pact-authority".as_ref(), pact_key.as_ref(), &bump[..]];
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.pact_vault.to_account_info(),
                    mint: ctx.accounts.usdc_mint.to_account_info(),
                    to: ctx.accounts.order_vault.to_account_info(),
                    authority: ctx.accounts.pact_vault_authority.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.usdc_mint.decimals,
        )?;

        let order = &mut ctx.accounts.purchase_order;
        order.state = OrderState::Escrowed;
        order.escrowed_at = now;
        order.ship_by = ship_by;

        emit!(OrderEscrowed {
            order: order_key,
            pact: Some(pact_key),
            amount,
            ship_by,
            at: now,
        });

        Ok(())
    }

    /// The supplier marks the order shipped inside its ship window.
    ///
    /// Signers: `PurchaseOrder.supplier`. The hash is the only evidence stored;
    /// the receipt photo never reaches the chain.
    pub fn mark_shipped(ctx: Context<MarkShipped>, shipment_hash: [u8; 32]) -> Result<()> {
        let market = &ctx.accounts.market_config;
        let now = Clock::get()?.unix_timestamp;

        let order = &ctx.accounts.purchase_order;
        require!(order.state == OrderState::Escrowed, FiapactError::WrongOrderState);
        require!(now <= order.ship_by, FiapactError::ShipWindowClosed);
        require!(market.confirm_window_secs > 0, FiapactError::InvalidWindow);

        let confirm_by = now
            .checked_add(market.confirm_window_secs)
            .ok_or(FiapactError::MathOverflow)?;
        let order_key = order.key();
        let supplier = order.supplier;

        let order = &mut ctx.accounts.purchase_order;
        order.state = OrderState::Shipped;
        order.shipped_at = now;
        order.confirm_by = confirm_by;
        order.shipment_hash = shipment_hash;

        emit!(OrderShipped {
            order: order_key,
            supplier,
            shipment_hash,
            confirm_by,
            at: now,
        });

        Ok(())
    }

    /// The borrower confirms delivery; this is the ONLY release gate of the
    /// catalog escrow (spec 003 §5.4, spec review §3.5 item 6).
    ///
    /// Signers: `PurchaseOrder.merchant`, the borrower itself. The money leaves
    /// the order vault for `SupplierProfile.settlement` — never for the borrower,
    /// never for the platform — and the Pact moves to `SupplierPaid` so that
    /// `repay_split` can accept the repayment that follows.
    pub fn confirm_delivery(
        ctx: Context<ConfirmDelivery>,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;

        let order = &ctx.accounts.purchase_order;
        require!(order.state == OrderState::Shipped, FiapactError::WrongOrderState);
        require!(now <= order.confirm_by, FiapactError::ConfirmWindowClosed);
        require!(order.total > 0, FiapactError::ZeroAmount);
        require!(
            ctx.accounts.order_vault.amount >= order.total,
            FiapactError::InsufficientEscrow
        );

        let order_key = order.key();
        let merchant = order.merchant;
        let supplier = order.supplier;
        let listing_key = order.listing;
        let qty = order.qty;
        let amount = order.total;
        let pact_key = ctx.accounts.pact.key();

        // The delivery receipt must not be released twice, and only for its own
        // Pact.
        require!(order.pact == Some(pact_key), FiapactError::InvalidPactState);
        require!(
            ctx.accounts.pact.state == PactState::Funded,
            FiapactError::InvalidPactState
        );
        require!(
            ctx.accounts.pact_escrow.pact == pact_key,
            FiapactError::InvalidPactState
        );

        let bump = [ctx.bumps.order_authority];
        let seeds: &[&[u8]] = &[b"order-authority".as_ref(), order_key.as_ref(), &bump[..]];
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.order_vault.to_account_info(),
                    mint: ctx.accounts.usdc_mint.to_account_info(),
                    to: ctx.accounts.supplier_settlement.to_account_info(),
                    authority: ctx.accounts.order_authority.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.usdc_mint.decimals,
        )?;

        let order = &mut ctx.accounts.purchase_order;
        order.state = OrderState::Released;
        order.released_amount = amount;
        order.released_by_confirmation = true;
        order.closed_at = now;
        order.evidence_hash = evidence_hash;

        let pact = &mut ctx.accounts.pact;
        pact.state = PactState::SupplierPaid;

        let escrow = &mut ctx.accounts.pact_escrow;
        escrow.released_to_supplier = escrow
            .released_to_supplier
            .checked_add(amount)
            .ok_or(FiapactError::MathOverflow)?;

        let inventory = &mut ctx.accounts.inventory_position;
        stamp_inventory(
            inventory,
            merchant,
            listing_key,
            ctx.bumps.inventory_position,
        );
        inventory.on_hand = inventory
            .on_hand
            .checked_add(qty)
            .ok_or(FiapactError::MathOverflow)?;
        inventory.delivered_total = inventory
            .delivered_total
            .checked_add(qty as u64)
            .ok_or(FiapactError::MathOverflow)?;

        let supplier_profile = &mut ctx.accounts.supplier_profile;
        supplier_profile.orders_released = supplier_profile
            .orders_released
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        emit!(DeliveryConfirmed {
            order: order_key,
            merchant,
            evidence_hash,
            at: now,
        });
        emit!(EscrowReleased {
            order: order_key,
            pact: Some(pact_key),
            supplier,
            amount,
            by_confirmation: true,
            at: now,
        });

        Ok(())
    }

    /// Close an order whose window ran out (spec 003 §5.4, spec review §3.5
    /// items 6 and 7). Permissionless crank: any signer may call it, and the
    /// program decides by the deadlines alone.
    ///
    /// - not shipped inside `ship_by`: the money goes back to the funder through
    ///   the Pact vault, in the same instruction, and the Pact is `Cancelled`;
    /// - shipped but not confirmed inside `confirm_by`: the money is released to
    ///   the supplier, but `released_by_confirmation` stays `false`, so
    ///   `evaluate_pact` never levels the borrower up on a silent confirmation.
    pub fn expire_order(ctx: Context<ExpireOrder>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;

        let order = &ctx.accounts.purchase_order;
        let pact_key = ctx.accounts.pact.key();
        require!(order.pact == Some(pact_key), FiapactError::InvalidPactState);
        // Only a Funded Pact has money to move; any other state is a stale call.
        require!(
            ctx.accounts.pact.state == PactState::Funded,
            FiapactError::InvalidPactState
        );
        require!(
            ctx.accounts.pact_escrow.pact == pact_key,
            FiapactError::InvalidPactState
        );

        let order_key = order.key();
        let merchant = order.merchant;
        let supplier = order.supplier;
        let listing_key = order.listing;
        let qty = order.qty;
        let amount = order.total;
        let state = order.state;
        require!(
            ctx.accounts.order_vault.amount >= amount,
            FiapactError::InsufficientEscrow
        );

        let decimals = ctx.accounts.usdc_mint.decimals;

        match state {
            OrderState::Escrowed => {
                require!(now > ctx.accounts.purchase_order.ship_by, FiapactError::ShipWindowOpen);

                // Leg 1: order vault -> Pact vault, signed by the order authority.
                let order_bump = [ctx.bumps.order_authority];
                let order_seeds: &[&[u8]] = &[
                    b"order-authority".as_ref(),
                    order_key.as_ref(),
                    &order_bump[..],
                ];
                token::transfer_checked(
                    CpiContext::new_with_signer(
                        ctx.accounts.token_program.key(),
                        TransferChecked {
                            from: ctx.accounts.order_vault.to_account_info(),
                            mint: ctx.accounts.usdc_mint.to_account_info(),
                            to: ctx.accounts.pact_vault.to_account_info(),
                            authority: ctx.accounts.order_authority.to_account_info(),
                        },
                        &[order_seeds],
                    ),
                    amount,
                    decimals,
                )?;

                // Leg 2: Pact vault -> funder, signed by the Pact authority, so
                // the funder is made whole in the very same instruction.
                let pact_bump = [ctx.bumps.pact_vault_authority];
                let pact_seeds: &[&[u8]] = &[
                    b"pact-authority".as_ref(),
                    pact_key.as_ref(),
                    &pact_bump[..],
                ];
                token::transfer_checked(
                    CpiContext::new_with_signer(
                        ctx.accounts.token_program.key(),
                        TransferChecked {
                            from: ctx.accounts.pact_vault.to_account_info(),
                            mint: ctx.accounts.usdc_mint.to_account_info(),
                            to: ctx.accounts.funder_ata.to_account_info(),
                            authority: ctx.accounts.pact_vault_authority.to_account_info(),
                        },
                        &[pact_seeds],
                    ),
                    amount,
                    decimals,
                )?;

                let order = &mut ctx.accounts.purchase_order;
                order.state = OrderState::Refunded;
                order.refunded_amount = amount;
                order.released_by_confirmation = false;
                order.closed_at = now;

                let inventory = &mut ctx.accounts.inventory_position;
                stamp_inventory(
                    inventory,
                    merchant,
                    listing_key,
                    ctx.bumps.inventory_position,
                );

                let listing = &mut ctx.accounts.listing;
                listing.qty_available = listing
                    .qty_available
                    .checked_add(qty)
                    .ok_or(FiapactError::MathOverflow)?;

                let pact = &mut ctx.accounts.pact;
                pact.state = PactState::Cancelled;
                pact.closed_at = now;

                let escrow = &mut ctx.accounts.pact_escrow;
                escrow.outstanding = 0;

                let supplier_profile = &mut ctx.accounts.supplier_profile;
                supplier_profile.orders_refunded_not_shipped = supplier_profile
                    .orders_refunded_not_shipped
                    .checked_add(1)
                    .ok_or(FiapactError::MathOverflow)?;

                emit!(OrderRefunded {
                    order: order_key,
                    pact: Some(pact_key),
                    funder: ctx.accounts.funder.key(),
                    amount,
                    at: now,
                });
            }
            OrderState::Shipped => {
                require!(
                    now > ctx.accounts.purchase_order.confirm_by,
                    FiapactError::ConfirmWindowOpen
                );

                let order_bump = [ctx.bumps.order_authority];
                let order_seeds: &[&[u8]] = &[
                    b"order-authority".as_ref(),
                    order_key.as_ref(),
                    &order_bump[..],
                ];
                token::transfer_checked(
                    CpiContext::new_with_signer(
                        ctx.accounts.token_program.key(),
                        TransferChecked {
                            from: ctx.accounts.order_vault.to_account_info(),
                            mint: ctx.accounts.usdc_mint.to_account_info(),
                            to: ctx.accounts.supplier_settlement.to_account_info(),
                            authority: ctx.accounts.order_authority.to_account_info(),
                        },
                        &[order_seeds],
                    ),
                    amount,
                    decimals,
                )?;

                let order = &mut ctx.accounts.purchase_order;
                order.state = OrderState::Released;
                order.released_amount = amount;
                // Never true here: a timeout is not a confirmation.
                order.released_by_confirmation = false;
                order.closed_at = now;

                let pact = &mut ctx.accounts.pact;
                pact.state = PactState::SupplierPaid;

                let escrow = &mut ctx.accounts.pact_escrow;
                escrow.released_to_supplier = escrow
                    .released_to_supplier
                    .checked_add(amount)
                    .ok_or(FiapactError::MathOverflow)?;

                let inventory = &mut ctx.accounts.inventory_position;
                stamp_inventory(
                    inventory,
                    merchant,
                    listing_key,
                    ctx.bumps.inventory_position,
                );
                inventory.on_hand = inventory
                    .on_hand
                    .checked_add(qty)
                    .ok_or(FiapactError::MathOverflow)?;
                inventory.delivered_total = inventory
                    .delivered_total
                    .checked_add(qty as u64)
                    .ok_or(FiapactError::MathOverflow)?;

                let supplier_profile = &mut ctx.accounts.supplier_profile;
                supplier_profile.orders_released = supplier_profile
                    .orders_released
                    .checked_add(1)
                    .ok_or(FiapactError::MathOverflow)?;

                emit!(EscrowReleased {
                    order: order_key,
                    pact: Some(pact_key),
                    supplier,
                    amount,
                    by_confirmation: false,
                    at: now,
                });
            }
            _ => return Err(FiapactError::WrongOrderState.into()),
        }

        Ok(())
    }

    /// The borrower opens a dispute on a shipped order (spec 003 §5.4).
    ///
    /// Signers: `PurchaseOrder.merchant`. Supplier-opened disputes are cut
    /// (spec review §3.5), so only the borrower side exists here. Opening a
    /// dispute freezes the release: only the officer can resolve it now.
    pub fn open_dispute(
        ctx: Context<OpenDispute>,
        reason: DisputeReason,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        let market = &ctx.accounts.market_config;
        let now = Clock::get()?.unix_timestamp;

        let order = &ctx.accounts.purchase_order;
        require!(order.state == OrderState::Shipped, FiapactError::DisputeNotAllowed);
        require!(market.dispute_window_secs > 0, FiapactError::InvalidWindow);
        let dispute_deadline = order
            .shipped_at
            .checked_add(market.dispute_window_secs)
            .ok_or(FiapactError::MathOverflow)?;
        require!(
            now <= core::cmp::min(order.confirm_by, dispute_deadline),
            FiapactError::DisputeNotAllowed
        );

        let order_key = order.key();
        let merchant = order.merchant;

        let order = &mut ctx.accounts.purchase_order;
        order.state = OrderState::Disputed;
        order.dispute = DisputeRecord {
            opened_by: 1,
            reason,
            evidence_hash,
            opened_at: now,
            resolution: DisputeResolution::None,
            supplier_bps: 0,
            resolver: Pubkey::default(),
            resolution_hash: [0u8; 32],
        };

        let profile = &mut ctx.accounts.merchant_profile;
        profile.disputes_opened = profile
            .disputes_opened
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        let supplier_profile = &mut ctx.accounts.supplier_profile;
        supplier_profile.disputes_against = supplier_profile
            .disputes_against
            .checked_add(1)
            .ok_or(FiapactError::MathOverflow)?;

        emit!(DisputeOpened {
            order: order_key,
            merchant,
            reason: reason as u8,
            evidence_hash,
            at: now,
        });

        Ok(())
    }

    /// Resolve a dispute all-or-nothing (spec review §3.5 item 8).
    ///
    /// Signers: `Config.compliance_authority`. `supplier_bps` is `0` (the whole
    /// order goes back to the funder) or `10000` (the whole order goes to the
    /// supplier settlement account); partial splits are cut and rejected with
    /// `InvalidAward`. A supplier loss blocks the level-up, because only a
    /// confirmation release ever levels a borrower up.
    pub fn resolve_dispute(
        ctx: Context<ResolveDispute>,
        supplier_bps: u16,
        resolution_hash: [u8; 32],
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            supplier_bps == 0 || supplier_bps == 10_000,
            FiapactError::InvalidAward
        );

        let order = &ctx.accounts.purchase_order;
        require!(order.state == OrderState::Disputed, FiapactError::WrongOrderState);
        require!(order.dispute.opened_by != 0, FiapactError::DisputeNotAllowed);

        let pact_key = ctx.accounts.pact.key();
        require!(order.pact == Some(pact_key), FiapactError::InvalidPactState);
        require!(
            ctx.accounts.pact.state == PactState::Funded,
            FiapactError::InvalidPactState
        );
        require!(
            ctx.accounts.pact_escrow.pact == pact_key,
            FiapactError::InvalidPactState
        );

        let order_key = order.key();
        let merchant = order.merchant;
        let supplier = order.supplier;
        let listing_key = order.listing;
        let qty = order.qty;
        let amount = order.total;
        require!(
            ctx.accounts.order_vault.amount >= amount,
            FiapactError::InsufficientEscrow
        );

        let decimals = ctx.accounts.usdc_mint.decimals;
        let by = ctx.accounts.authority.key();

        if supplier_bps == 10_000 {
            let order_bump = [ctx.bumps.order_authority];
            let order_seeds: &[&[u8]] = &[
                b"order-authority".as_ref(),
                order_key.as_ref(),
                &order_bump[..],
            ];
            token::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    TransferChecked {
                        from: ctx.accounts.order_vault.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.supplier_settlement.to_account_info(),
                        authority: ctx.accounts.order_authority.to_account_info(),
                    },
                    &[order_seeds],
                ),
                amount,
                decimals,
            )?;

            let order = &mut ctx.accounts.purchase_order;
            order.state = OrderState::Released;
            order.released_amount = amount;
            order.released_by_confirmation = false;
            order.closed_at = now;

            let pact = &mut ctx.accounts.pact;
            pact.state = PactState::SupplierPaid;

            let escrow = &mut ctx.accounts.pact_escrow;
            escrow.released_to_supplier = escrow
                .released_to_supplier
                .checked_add(amount)
                .ok_or(FiapactError::MathOverflow)?;

            let inventory = &mut ctx.accounts.inventory_position;
            stamp_inventory(
                inventory,
                merchant,
                listing_key,
                ctx.bumps.inventory_position,
            );
            inventory.on_hand = inventory
                .on_hand
                .checked_add(qty)
                .ok_or(FiapactError::MathOverflow)?;
            inventory.delivered_total = inventory
                .delivered_total
                .checked_add(qty as u64)
                .ok_or(FiapactError::MathOverflow)?;

            let supplier_profile = &mut ctx.accounts.supplier_profile;
            supplier_profile.orders_released = supplier_profile
                .orders_released
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;

            // The borrower opened a dispute and lost it.
            let profile = &mut ctx.accounts.merchant_profile;
            profile.disputes_lost = profile
                .disputes_lost
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;

            emit!(EscrowReleased {
                order: order_key,
                pact: Some(pact_key),
                supplier,
                amount,
                by_confirmation: false,
                at: now,
            });
        } else {
            // Leg 1: order vault -> Pact vault, signed by the order authority.
            let order_bump = [ctx.bumps.order_authority];
            let order_seeds: &[&[u8]] = &[
                b"order-authority".as_ref(),
                order_key.as_ref(),
                &order_bump[..],
            ];
            token::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    TransferChecked {
                        from: ctx.accounts.order_vault.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.pact_vault.to_account_info(),
                        authority: ctx.accounts.order_authority.to_account_info(),
                    },
                    &[order_seeds],
                ),
                amount,
                decimals,
            )?;

            // Leg 2: Pact vault -> funder, signed by the Pact authority.
            let pact_bump = [ctx.bumps.pact_vault_authority];
            let pact_seeds: &[&[u8]] = &[
                b"pact-authority".as_ref(),
                pact_key.as_ref(),
                &pact_bump[..],
            ];
            token::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    TransferChecked {
                        from: ctx.accounts.pact_vault.to_account_info(),
                        mint: ctx.accounts.usdc_mint.to_account_info(),
                        to: ctx.accounts.funder_ata.to_account_info(),
                        authority: ctx.accounts.pact_vault_authority.to_account_info(),
                    },
                    &[pact_seeds],
                ),
                amount,
                decimals,
            )?;

            let order = &mut ctx.accounts.purchase_order;
            order.state = OrderState::Refunded;
            order.refunded_amount = amount;
            order.closed_at = now;

            let inventory = &mut ctx.accounts.inventory_position;
            stamp_inventory(
                inventory,
                merchant,
                listing_key,
                ctx.bumps.inventory_position,
            );

            let listing = &mut ctx.accounts.listing;
            listing.qty_available = listing
                .qty_available
                .checked_add(qty)
                .ok_or(FiapactError::MathOverflow)?;

            let pact = &mut ctx.accounts.pact;
            pact.state = PactState::Cancelled;
            pact.closed_at = now;

            let escrow = &mut ctx.accounts.pact_escrow;
            escrow.outstanding = 0;

            // Only the dispute counter moves: this order WAS shipped, so it must
            // never be reported as a not-shipped refund (spec 005 F-07).
            let supplier_profile = &mut ctx.accounts.supplier_profile;
            supplier_profile.disputes_lost = supplier_profile
                .disputes_lost
                .checked_add(1)
                .ok_or(FiapactError::MathOverflow)?;

            emit!(OrderRefunded {
                order: order_key,
                pact: Some(pact_key),
                funder: ctx.accounts.funder.key(),
                amount,
                at: now,
            });
        }

        let order = &mut ctx.accounts.purchase_order;
        order.dispute.resolution = if supplier_bps == 10_000 {
            DisputeResolution::Released
        } else {
            DisputeResolution::Refunded
        };
        order.dispute.supplier_bps = supplier_bps;
        order.dispute.resolver = by;
        order.dispute.resolution_hash = resolution_hash;

        emit!(DisputeResolved {
            order: order_key,
            merchant,
            supplier_bps,
            resolution_hash,
            by,
            at: now,
        });

        Ok(())
    }

    /// Freeze a merchant line, and optionally one of its active Pacts.
    ///
    /// Signers: `Config.compliance_authority` — an officer, verified
    /// cryptographically, never the AI agent (the agent holds no signer).
    ///
    /// Freezing blocks new Pacts and level upgrades. It does **not** block money
    /// coming in: `repay_split`, `record_offchain_sale` and `daily_close` keep
    /// working on a frozen line, because freezing must never make hiding a sale
    /// rational. There is no unfreeze instruction in this MVP.
    ///
    /// This instruction never moves tokens.
    pub fn freeze_line(
        ctx: Context<FreezeLine>,
        action: FreezeAction,
        reason_code: u8,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let by = ctx.accounts.authority.key();
        let merchant = ctx.accounts.merchant_profile.owner;

        // The profile and the Pact must belong to the same borrower, or the
        // officer would mutate one borrower's Pact under another's event.
        if let Some(pact) = ctx.accounts.pact.as_ref() {
            require!(
                pact.merchant == merchant,
                FiapactError::NotThePactMerchant
            );
        }

        match action {
            FreezeAction::Freeze => {
                let profile = &mut ctx.accounts.merchant_profile;
                // Idempotent on the line: a frozen line stays frozen, so the
                // officer can still freeze an active Pact in a second call.
                profile.frozen = true;

                let frozen_pact = match ctx.accounts.pact.as_mut() {
                    Some(pact) => {
                        // Only an active obligation can be frozen. `Repaid` and
                        // `Defaulted` are facts and are never touched; `Draft`,
                        // `Listed` and `Funded` have nothing to freeze yet.
                        require!(
                            matches!(
                                pact.state,
                                PactState::SupplierPaid | PactState::Repaying | PactState::Frozen
                            ),
                            FiapactError::InvalidPactState
                        );
                        pact.state = PactState::Frozen;
                        Some(pact.key())
                    }
                    None => None,
                };

                emit!(LineFrozen {
                    merchant,
                    pact: frozen_pact,
                    reason_code,
                    by,
                    at: now,
                });
            }
            FreezeAction::Release => {
                // Spec review §3.3: releasing clears both markers and puts a
                // frozen Pact back to Repaying. Money still lands regardless.
                let profile = &mut ctx.accounts.merchant_profile;
                let was_frozen = profile.frozen;
                let was_locked = profile.locked;
                profile.frozen = false;
                profile.locked = false;

                let released_pact = match ctx.accounts.pact.as_mut() {
                    Some(pact) => {
                        if pact.state == PactState::Frozen {
                            pact.state = PactState::Repaying;
                        }
                        Some(pact.key())
                    }
                    None => None,
                };

                emit!(LineReleased {
                    merchant,
                    pact: released_pact,
                    unfrozen: was_frozen,
                    unlocked: was_locked,
                    reason_code,
                    by,
                    at: now,
                });
            }
            FreezeAction::WriteOff => {
                // Spec review §3.3: write-off is the only path to `Defaulted`.
                // Anyone can then crank `evaluate_pact` to downgrade and lock.
                let pact = ctx
                    .accounts
                    .pact
                    .as_mut()
                    .ok_or(FiapactError::InvalidPactState)?;
                require!(
                    pact.state == PactState::Frozen,
                    FiapactError::InvalidPactState
                );
                let pact_key = pact.key();
                pact.state = PactState::Defaulted;
                pact.closed_at = now;

                emit!(PactDefaulted {
                    pact: pact_key,
                    merchant,
                    by,
                    reason_code,
                    at: now,
                });
            }
        }

        Ok(())
    }

}

// ---------------------------------------------------------------------------
// Instruction arguments
// ---------------------------------------------------------------------------

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RegisterMerchantArgs {
    /// Borrower wallet that will own the profile and sign `create_pact`.
    pub merchant_owner: Pubkey,
    /// Who the borrower is (spec 002 §2).
    pub kind: BorrowerKind,
    /// Which attestation was issued: KYB for a registered business, KYC otherwise.
    pub verification: VerificationKind,
    /// Primary income proof used for the level.
    pub income_source: IncomeSource,
    /// How this borrower repays.
    pub repay_mode: RepayMode,
    /// Rail-B settlement period; ignored when `repay_mode = FixedInstallments`.
    pub close_period: ClosePeriod,
    /// SHA-256 of the KYC **or** KYB file, salted. No PII, no ID in the clear.
    pub verification_hash: [u8; 32],
    /// Attested incoming volume over the review window, USDC base units.
    pub attested_income: u64,
    /// Verification tier (0..=MAX_TIER).
    pub tier: u8,
    /// Attestation expiry, unix seconds. Must be in the future.
    pub expires_at: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RegisterSupplierArgs {
    /// Supplier's signing wallet and profile owner.
    pub supplier_owner: Pubkey,
    /// SHA-256 of the KYB file, salted. No PII.
    pub verification_hash: [u8; 32],
    /// SHA-256 of the sanctions/PEP/wallet screening record.
    pub screening_hash: [u8; 32],
    pub category: SupplierCategory,
    /// KYB expiry, unix seconds. Must be in the future.
    pub expires_at: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CreateListingArgs {
    /// Short public code, ASCII, no PII.
    pub sku_code: [u8; 16],
    /// SHA-256 of the off-chain title + photo + description.
    pub title_hash: [u8; 32],
    pub unit: ListingUnit,
    pub unit_price: u64,
    pub qty_available: u32,
    pub min_order_qty: u32,
    pub lead_time_hours: u16,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RegisterFunderArgs {
    /// Funder wallet that will sign `fund_pact`.
    pub funder_owner: Pubkey,
    /// SHA-256 of the KYC file. No documents on chain.
    pub kyc_hash: [u8; 32],
    /// SHA-256 of the source-of-funds / sanctions screening receipt.
    pub screening_hash: [u8; 32],
    /// Verification tier (0..=MAX_TIER).
    pub tier: u8,
    /// Screening verdict. `true` is recorded and blocks funding later.
    pub sanctioned: bool,
    /// Per-Pact limit for this funder, USDC base units. Must be > 0.
    pub limit_per_pact: u64,
    /// When the screening was last run, unix seconds.
    pub screened_at: i64,
    /// Attestation expiry, unix seconds. Must be in the future.
    pub expires_at: i64,
}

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
    /// What this Pact is for (spec 002 §3). `CatalogOrder` links it to a PO.
    pub purpose_kind: PurposeKind,
    /// Installment size in base units; must be 0 unless FixedInstallments.
    pub installment_amount: u64,
    /// Days between installments; must be 0 unless FixedInstallments.
    pub installment_every_days: u16,
    /// Suggested level (0..=MAX_LEVEL). A human confirms it.
    pub level: u8,
    pub grade: Grade,
    /// Attestor signature over the proposed terms.
    pub terms_attestor: Pubkey,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RecordOffchainSaleArgs {
    /// Unique per Pact, equal to `Pact.next_sale_nonce`.
    pub nonce: u64,
    /// Sale amount in USDC base units, cash received off chain.
    pub amount: u64,
    /// Caracas business date (`yyyymmdd`) the sale belongs to. Must be today.
    pub close_date: u32,
    /// `PagoMovil` or `Cash`. `SolanaPay` belongs to rail A.
    pub method: SaleMethod,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RepaySplitArgs {
    /// Unique per Pact. Burning a nonce prevents replaying the same sale.
    pub nonce: u64,
    /// Sale amount in USDC base units.
    pub amount: u64,
}

// ---------------------------------------------------------------------------
// Account contexts
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct InitializePlatform<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + Config::INIT_SPACE,
        seeds = [b"config"],
        bump,
    )]
    pub config: Account<'info, Config>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeMarket<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Only the platform authority creates the market config.
    #[account(
        mut,
        constraint = authority.key() == config.authority @ FiapactError::UnauthorizedAuthority,
    )]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + MarketConfig::INIT_SPACE,
        seeds = [b"market-config"],
        bump,
    )]
    pub market_config: Account<'info, MarketConfig>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(args: RegisterMerchantArgs)]
pub struct RegisterMerchant<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Pilot rule: only the compliance authority may issue attestations.
    #[account(
        mut,
        constraint = attestor.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub attestor: Signer<'info>,

    #[account(
        init,
        payer = attestor,
        space = 8 + MerchantProfile::INIT_SPACE,
        seeds = [b"merchant", args.merchant_owner.as_ref()],
        bump,
    )]
    pub merchant_profile: Account<'info, MerchantProfile>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(args: RegisterFunderArgs)]
pub struct RegisterFunder<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Pilot rule: only the compliance authority may issue attestations.
    #[account(
        mut,
        constraint = attestor.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub attestor: Signer<'info>,

    #[account(
        init,
        payer = attestor,
        space = 8 + FunderProfile::INIT_SPACE,
        seeds = [b"funder", args.funder_owner.as_ref()],
        bump,
    )]
    pub funder_profile: Account<'info, FunderProfile>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(args: RegisterSupplierArgs)]
pub struct RegisterSupplier<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Pilot rule: only the compliance authority may attest a supplier.
    #[account(
        mut,
        constraint = attestor.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub attestor: Signer<'info>,

    #[account(
        init,
        payer = attestor,
        space = 8 + SupplierProfile::INIT_SPACE,
        seeds = [b"supplier", args.supplier_owner.as_ref()],
        bump,
    )]
    pub supplier_profile: Account<'info, SupplierProfile>,

    /// The supplier's settlement token account: the only release destination,
    /// proven here against the platform mint and the supplier owner.
    #[account(
        token::mint = config.usdc_mint,
        constraint = settlement.owner == args.supplier_owner @ FiapactError::WrongSupplier,
    )]
    pub settlement: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(args: CreateListingArgs)]
pub struct CreateListing<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// The supplier that owns the profile and signs the listing.
    #[account(mut)]
    pub supplier: Signer<'info>,

    #[account(
        mut,
        seeds = [b"supplier", supplier.key().as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Account<'info, SupplierProfile>,

    #[account(
        init,
        payer = supplier,
        space = 8 + Listing::INIT_SPACE,
        seeds = [
            b"listing",
            supplier.key().as_ref(),
            &supplier_profile.listing_count.to_le_bytes(),
        ],
        bump,
    )]
    pub listing: Account<'info, Listing>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetSupplierStatus<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        constraint = attestor.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub attestor: Signer<'info>,

    #[account(mut)]
    pub supplier_profile: Account<'info, SupplierProfile>,
}

#[derive(Accounts)]
#[instruction(args: CreatePactArgs)]
pub struct CreatePact<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Merchant profile. The seed binds `owner` to the signing merchant, so no
    /// other profile can be substituted for this signer.
    #[account(
        seeds = [b"merchant", merchant.key().as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Account<'info, MerchantProfile>,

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

    /// Program-derived escrow vault. Never an externally creatable token account:
    /// the address is the `pact-vault` PDA and only the `pact-authority` PDA can
    /// sign for it.
    #[account(
        init,
        payer = merchant,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = vault_authority,
    )]
    pub vault: Account<'info, TokenAccount>,

    /// CHECK: PDA that owns the vault token account. Validated by its seeds.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub vault_authority: UncheckedAccount<'info>,

    /// Devnet USDC mint of the vault. Pinned to `Config.usdc_mint`.
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateOrder<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(seeds = [b"market-config"], bump = market_config.bump)]
    pub market_config: Account<'info, MarketConfig>,

    /// The borrower profile. The seed binds `owner` to the signing merchant and
    /// `po_count` is the order index seed, so an order cannot pick its own index.
    #[account(
        mut,
        seeds = [b"merchant", merchant.key().as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Box<Account<'info, MerchantProfile>>,

    #[account(
        mut,
        constraint = pact.merchant == merchant.key() @ FiapactError::NotThePactMerchant,
    )]
    pub pact: Box<Account<'info, Pact>>,

    /// The supplier the Pact pays. Its owner must equal `Pact.supplier`.
    #[account(
        seeds = [b"supplier", pact.supplier.as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Box<Account<'info, SupplierProfile>>,

    /// The one listing this order buys. It must belong to the Pact's supplier.
    #[account(
        mut,
        constraint = listing.supplier == supplier_profile.owner @ FiapactError::ListingSupplierMismatch,
    )]
    pub listing: Box<Account<'info, Listing>>,

    #[account(
        init,
        payer = merchant,
        space = 8 + PurchaseOrder::INIT_SPACE,
        seeds = [
            b"po",
            merchant.key().as_ref(),
            &merchant_profile.po_count.to_le_bytes(),
        ],
        bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    /// The order's own vault. It starts empty: funds only arrive by escrow_order.
    #[account(
        init,
        payer = merchant,
        seeds = [b"order-vault", purchase_order.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = order_authority,
    )]
    pub order_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that owns the order vault. Validated by its seeds.
    #[account(seeds = [b"order-authority", purchase_order.key().as_ref()], bump)]
    pub order_authority: UncheckedAccount<'info>,

    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ConfirmTerms<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    /// Pilot rule: the confirming human must be the Pact-level terms attestor
    /// and, on this build, that attestor must be `Config.compliance_authority`.
    #[account(
        constraint = attestor.key() == pact.terms_attestor @ FiapactError::UnauthorizedAuthority,
        constraint = attestor.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub attestor: Signer<'info>,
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

    #[account(mut, token::mint = config.usdc_mint, token::authority = funder)]
    pub funder_ata: Account<'info, TokenAccount>,

    /// The deterministic `pact-vault` PDA created by `create_pact`.
    #[account(
        mut,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = vault_authority,
    )]
    pub vault: Account<'info, TokenAccount>,

    /// CHECK: PDA that owns the vault token account. Validated by the seed.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub vault_authority: UncheckedAccount<'info>,

    /// Devnet USDC mint. Pinned to `Config.usdc_mint`.
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PaySupplier<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    /// The Pact funder, or `Config.authority` as a fallback operator.
    #[account(
        constraint = caller.key() == pact.funder || caller.key() == config.authority @ FiapactError::UnauthorizedAuthority,
    )]
    pub caller: Signer<'info>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    /// The deterministic `pact-vault` PDA created by `create_pact`.
    #[account(
        mut,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = vault_authority,
    )]
    pub vault: Account<'info, TokenAccount>,

    /// CHECK: must equal `Pact.supplier`. Enforced by `address`.
    #[account(address = pact.supplier)]
    pub supplier: UncheckedAccount<'info>,

    /// Supplier token account: owner/authority must be the Pact supplier.
    #[account(mut, token::mint = usdc_mint, token::authority = supplier)]
    pub supplier_ata: Account<'info, TokenAccount>,

    /// CHECK: PDA that signs the vault transfer. Validated by the seed.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub vault_authority: UncheckedAccount<'info>,

    /// Devnet USDC mint of the vault. Pinned to `Config.usdc_mint`.
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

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

    #[account(mut, token::mint = usdc_mint, token::authority = payer)]
    pub payer_ata: Account<'info, TokenAccount>,

    /// CHECK: the Pact funder wallet. Enforced by `address`.
    #[account(address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    #[account(mut, token::mint = usdc_mint, token::authority = funder)]
    pub funder_ata: Account<'info, TokenAccount>,

    /// CHECK: the Pact merchant wallet. Enforced by `address`.
    #[account(address = pact.merchant)]
    pub merchant: UncheckedAccount<'info>,

    #[account(mut, token::mint = usdc_mint, token::authority = merchant)]
    pub merchant_ata: Account<'info, TokenAccount>,

    /// CHECK: platform fee vault owner. Enforced by `address`.
    #[account(address = config.authority)]
    pub fee_authority: UncheckedAccount<'info>,

    #[account(mut, token::mint = usdc_mint, token::authority = fee_authority)]
    pub fee_vault: Account<'info, TokenAccount>,

    /// Devnet USDC mint. Pinned to `Config.usdc_mint`.
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(close_date: u32)]
pub struct DailyCloseCtx<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    /// Only the Pact merchant may close its business day.
    #[account(
        mut,
        constraint = merchant.key() == pact.merchant @ FiapactError::NotThePactMerchant,
    )]
    pub merchant: Signer<'info>,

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

    #[account(mut, token::mint = usdc_mint, token::authority = merchant)]
    pub merchant_ata: Account<'info, TokenAccount>,

    /// CHECK: the Pact funder wallet. Enforced by `address`.
    #[account(address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    #[account(mut, token::mint = usdc_mint, token::authority = funder)]
    pub funder_ata: Account<'info, TokenAccount>,

    /// CHECK: platform fee vault owner. Enforced by `address`.
    #[account(address = config.authority)]
    pub fee_authority: UncheckedAccount<'info>,

    #[account(mut, token::mint = usdc_mint, token::authority = fee_authority)]
    pub fee_vault: Account<'info, TokenAccount>,

    /// Devnet USDC mint. Pinned to `Config.usdc_mint`.
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(args: RecordOffchainSaleArgs)]
pub struct RecordOffchainSale<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub pact: Account<'info, Pact>,

    /// Only the Pact merchant may record a sale.
    #[account(
        mut,
        constraint = merchant.key() == pact.merchant @ FiapactError::NotThePactMerchant,
    )]
    pub merchant: Signer<'info>,

    /// The borrower profile, for its close period (daily or weekly).
    #[account(
        seeds = [b"merchant", merchant.key().as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Account<'info, MerchantProfile>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Account<'info, PactEscrow>,

    /// One close per (pact, business date). Created on the first sale of the day
    /// and reused by every later sale of that day.
    #[account(
        init_if_needed,
        payer = merchant,
        space = 8 + DailyClose::INIT_SPACE,
        seeds = [
            b"daily-close",
            pact.key().as_ref(),
            &args.close_date.to_le_bytes(),
        ],
        bump,
    )]
    pub daily_close: Account<'info, DailyClose>,

    #[account(
        init,
        payer = merchant,
        space = 8 + SaleReceipt::INIT_SPACE,
        seeds = [
            b"sale-receipt",
            pact.key().as_ref(),
            &args.nonce.to_le_bytes(),
        ],
        bump,
    )]
    pub sale_receipt: Account<'info, SaleReceipt>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct EvaluatePact<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [b"merchant", merchant_profile.owner.as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Account<'info, MerchantProfile>,

    #[account(
        mut,
        constraint = pact.merchant == merchant_profile.owner @ FiapactError::NotThePactMerchant,
    )]
    pub pact: Account<'info, Pact>,

    /// The open close to audit, when the caller has one.
    #[account(mut)]
    pub daily_close: Option<Account<'info, DailyClose>>,

    /// The order of a catalog Pact, when the caller has one. A catalog Pact
    /// without this account can never level up (spec review §3.2).
    #[account(mut)]
    pub purchase_order: Option<Account<'info, PurchaseOrder>>,
}

#[derive(Accounts)]
pub struct EscrowOrder<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(seeds = [b"market-config"], bump = market_config.bump)]
    pub market_config: Account<'info, MarketConfig>,

    #[account(constraint = pact.state == PactState::Funded @ FiapactError::InvalidPactState)]
    pub pact: Box<Account<'info, Pact>>,

    #[account(
        mut,
        seeds = [
            b"po",
            pact.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
        constraint = purchase_order.pact == Some(pact.key()) @ FiapactError::InvalidPactState,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    /// The listing this order was priced at: its lead time caps `ship_by`.
    #[account(address = purchase_order.listing)]
    pub listing: Box<Account<'info, Listing>>,

    /// The Pact vault the money comes from. Only the Pact authority can sign it.
    #[account(
        mut,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = pact_vault_authority,
    )]
    pub pact_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the Pact vault transfer. Validated by its seeds.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub pact_vault_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"order-vault", purchase_order.key().as_ref()],
        bump = purchase_order.vault_bump,
        token::mint = usdc_mint,
        token::authority = order_authority,
    )]
    pub order_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that owns the order vault. Validated by its seeds.
    #[account(seeds = [b"order-authority", purchase_order.key().as_ref()], bump)]
    pub order_authority: UncheckedAccount<'info>,

    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct MarkShipped<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(seeds = [b"market-config"], bump = market_config.bump)]
    pub market_config: Account<'info, MarketConfig>,

    /// The supplier that fulfils the order: the only account that may ship it.
    #[account(
        constraint = supplier.key() == purchase_order.supplier @ FiapactError::NotOrderSupplier,
    )]
    pub supplier: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"po",
            purchase_order.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,
}

#[derive(Accounts)]
pub struct ConfirmDelivery<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// The borrower that owns the order, and the only account that may confirm.
    #[account(
        mut,
        constraint = merchant.key() == purchase_order.merchant @ FiapactError::NotOrderBorrower,
    )]
    pub merchant: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"po",
            purchase_order.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    #[account(
        mut,
        constraint = pact.key() == purchase_order.pact.unwrap_or_default() @ FiapactError::InvalidPactState,
    )]
    pub pact: Box<Account<'info, Pact>>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Box<Account<'info, PactEscrow>>,

    #[account(
        mut,
        seeds = [b"order-vault", purchase_order.key().as_ref()],
        bump = purchase_order.vault_bump,
        token::mint = usdc_mint,
        token::authority = order_authority,
    )]
    pub order_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the release. Validated by its seeds.
    #[account(seeds = [b"order-authority", purchase_order.key().as_ref()], bump)]
    pub order_authority: UncheckedAccount<'info>,

    /// The supplier the order belongs to, for its release counter.
    #[account(
        mut,
        seeds = [b"supplier", purchase_order.supplier.as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Box<Account<'info, SupplierProfile>>,

    /// The only release destination this order will accept, fixed at creation.
    #[account(
        mut,
        address = purchase_order.supplier_settlement @ FiapactError::WrongReleaseDestination,
        token::mint = usdc_mint,
        token::authority = supplier_profile.owner,
    )]
    pub supplier_settlement: Box<Account<'info, TokenAccount>>,

    /// Seeded by the order's own borrower, not by the signer, so a wrong signer
    /// is rejected by `NotOrderBorrower` instead of a confusing seed mismatch.
    #[account(
        init_if_needed,
        payer = merchant,
        space = 8 + InventoryPosition::INIT_SPACE,
        seeds = [
            b"inventory",
            purchase_order.merchant.as_ref(),
            purchase_order.listing.as_ref(),
        ],
        bump,
    )]
    pub inventory_position: Box<Account<'info, InventoryPosition>>,

    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExpireOrder<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// Any signer may crank this: the program decides by the deadlines alone.
    #[account(mut)]
    pub caller: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"po",
            purchase_order.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    /// The listing whose reserved quantity comes back on a refund.
    #[account(mut, address = purchase_order.listing)]
    pub listing: Box<Account<'info, Listing>>,

    #[account(
        mut,
        seeds = [b"supplier", purchase_order.supplier.as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Box<Account<'info, SupplierProfile>>,

    #[account(
        mut,
        constraint = pact.key() == purchase_order.pact.unwrap_or_default() @ FiapactError::InvalidPactState,
    )]
    pub pact: Box<Account<'info, Pact>>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Box<Account<'info, PactEscrow>>,

    #[account(
        mut,
        seeds = [b"order-vault", purchase_order.key().as_ref()],
        bump = purchase_order.vault_bump,
        token::mint = usdc_mint,
        token::authority = order_authority,
    )]
    pub order_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the order-side transfer. Validated by its seeds.
    #[account(seeds = [b"order-authority", purchase_order.key().as_ref()], bump)]
    pub order_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = pact_vault_authority,
    )]
    pub pact_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the Pact-side refund. Validated by its seeds.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub pact_vault_authority: UncheckedAccount<'info>,

    /// The only release destination this order will accept.
    #[account(
        mut,
        address = purchase_order.supplier_settlement @ FiapactError::WrongReleaseDestination,
        token::mint = usdc_mint,
        token::authority = supplier_profile.owner,
    )]
    pub supplier_settlement: Box<Account<'info, TokenAccount>>,

    /// CHECK: the Pact funder wallet. Enforced by `address`.
    #[account(address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    /// The refund destination: any token account the Pact funder owns on this
    /// mint, which is exactly as strict as funding itself (spec 005 F-05).
    #[account(
        mut,
        constraint = funder_ata.mint == config.usdc_mint
            && funder_ata.owner == funder.key() @ FiapactError::WrongRefundDestination,
    )]
    pub funder_ata: Box<Account<'info, TokenAccount>>,

    #[account(
        init_if_needed,
        payer = caller,
        space = 8 + InventoryPosition::INIT_SPACE,
        seeds = [
            b"inventory",
            purchase_order.merchant.as_ref(),
            purchase_order.listing.as_ref(),
        ],
        bump,
    )]
    pub inventory_position: Box<Account<'info, InventoryPosition>>,

    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OpenDispute<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(seeds = [b"market-config"], bump = market_config.bump)]
    pub market_config: Account<'info, MarketConfig>,

    /// Only the borrower may dispute: supplier-opened disputes are cut.
    #[account(
        mut,
        constraint = merchant.key() == purchase_order.merchant @ FiapactError::NotOrderBorrower,
    )]
    pub merchant: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"po",
            purchase_order.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    #[account(
        mut,
        seeds = [b"merchant", merchant.key().as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Box<Account<'info, MerchantProfile>>,

    #[account(
        mut,
        seeds = [b"supplier", purchase_order.supplier.as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Box<Account<'info, SupplierProfile>>,
}

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// The officer. A dispute is never settled by a party to it.
    #[account(
        mut,
        constraint = authority.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"po",
            purchase_order.merchant.as_ref(),
            &purchase_order.po_index.to_le_bytes(),
        ],
        bump = purchase_order.bump,
    )]
    pub purchase_order: Box<Account<'info, PurchaseOrder>>,

    #[account(
        mut,
        seeds = [b"merchant", purchase_order.merchant.as_ref()],
        bump = merchant_profile.bump,
    )]
    pub merchant_profile: Box<Account<'info, MerchantProfile>>,

    #[account(
        mut,
        seeds = [b"supplier", purchase_order.supplier.as_ref()],
        bump = supplier_profile.bump,
    )]
    pub supplier_profile: Box<Account<'info, SupplierProfile>>,

    #[account(mut, address = purchase_order.listing)]
    pub listing: Box<Account<'info, Listing>>,

    #[account(
        mut,
        constraint = pact.key() == purchase_order.pact.unwrap_or_default() @ FiapactError::InvalidPactState,
    )]
    pub pact: Box<Account<'info, Pact>>,

    #[account(
        mut,
        seeds = [b"pact-escrow", pact.key().as_ref()],
        bump = pact_escrow.bump,
    )]
    pub pact_escrow: Box<Account<'info, PactEscrow>>,

    #[account(
        mut,
        seeds = [b"order-vault", purchase_order.key().as_ref()],
        bump = purchase_order.vault_bump,
        token::mint = usdc_mint,
        token::authority = order_authority,
    )]
    pub order_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the order-side transfer. Validated by its seeds.
    #[account(seeds = [b"order-authority", purchase_order.key().as_ref()], bump)]
    pub order_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"pact-vault", pact.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = pact_vault_authority,
    )]
    pub pact_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA that signs the Pact-side refund. Validated by its seeds.
    #[account(seeds = [b"pact-authority", pact.key().as_ref()], bump)]
    pub pact_vault_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        address = purchase_order.supplier_settlement @ FiapactError::WrongReleaseDestination,
        token::mint = usdc_mint,
        token::authority = supplier_profile.owner,
    )]
    pub supplier_settlement: Box<Account<'info, TokenAccount>>,

    /// CHECK: the Pact funder wallet. Enforced by `address`.
    #[account(address = pact.funder)]
    pub funder: UncheckedAccount<'info>,

    /// The refund destination: any token account the Pact funder owns on this
    /// mint, which is exactly as strict as funding itself (spec 005 F-05).
    #[account(
        mut,
        constraint = funder_ata.mint == config.usdc_mint
            && funder_ata.owner == funder.key() @ FiapactError::WrongRefundDestination,
    )]
    pub funder_ata: Box<Account<'info, TokenAccount>>,

    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + InventoryPosition::INIT_SPACE,
        seeds = [
            b"inventory",
            purchase_order.merchant.as_ref(),
            purchase_order.listing.as_ref(),
        ],
        bump,
    )]
    pub inventory_position: Box<Account<'info, InventoryPosition>>,

    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FreezeLine<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,

    /// The compliance authority is the only account allowed to freeze a line.
    #[account(
        constraint = authority.key() == config.compliance_authority @ FiapactError::UnauthorizedCompliance,
    )]
    pub authority: Signer<'info>,

    #[account(mut)]
    pub merchant_profile: Account<'info, MerchantProfile>,

    /// Optional Pact to freeze alongside the merchant line. To freeze the line
    /// only, pass the program id as this account key.
    #[account(mut)]
    pub pact: Option<Account<'info, Pact>>,
}

