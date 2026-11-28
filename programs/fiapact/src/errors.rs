//! Program error codes.
//!
//! SKELETON ONLY. Codes are frozen from 6000 upward (Anchor convention). Once a
//! code is used in a released build it must never be renumbered.

use anchor_lang::prelude::*;

#[error_code]
pub enum FiapactError {
    // --- configuration / platform -----------------------------------------
    #[msg("Platform is paused")]
    PlatformPaused = 6000,
    #[msg("Signer is not the platform authority")]
    UnauthorizedAuthority = 6001,
    #[msg("Signer is not the compliance authority")]
    UnauthorizedCompliance = 6002,
    #[msg("Mint does not match Config.usdc_mint")]
    WrongMint = 6003,

    // --- onboarding / compliance ------------------------------------------
    #[msg("Merchant profile is missing or expired")]
    MerchantNotVerified = 6010,
    #[msg("Funder profile is missing or expired")]
    FunderNotVerified = 6011,
    #[msg("Address or owner hit a sanctions/PEP list")]
    ScreeningRejected = 6012,
    #[msg("Merchant level is frozen")]
    LineFrozen = 6013,
    #[msg("Amount exceeds the cap for this tier or level")]
    CapExceeded = 6014,

    // --- Pact lifecycle ----------------------------------------------------
    #[msg("Pact is not in the required state for this instruction")]
    InvalidPactState = 6020,
    #[msg("Pact is already funded")]
    AlreadyFunded = 6021,
    #[msg("Pact must be funded before this instruction")]
    NotFunded = 6022,
    #[msg("Signer is not the funder of this Pact")]
    NotThePactFunder = 6023,
    #[msg("Signer is not the merchant of this Pact")]
    NotThePactMerchant = 6024,
    #[msg("Supplier account does not match the Pact")]
    WrongSupplier = 6025,
    #[msg("Terms were not confirmed by a human")]
    TermsNotConfirmed = 6026,
    #[msg("Amount must be greater than zero")]
    ZeroAmount = 6027,
    #[msg("Arithmetic overflow")]
    MathOverflow = 6028,
    #[msg("Pact is closed or defaulted")]
    PactClosed = 6029,

    // --- settlement --------------------------------------------------------
    #[msg("Sale nonce already used for this Pact")]
    DuplicateSaleNonce = 6030,
    #[msg("Sale nonce jumped ahead of the expected sequence")]
    SaleNonceOutOfOrder = 6031,
    #[msg("Repayment basis points are invalid")]
    InvalidRepayTerms = 6032,
    #[msg("Daily close is already settled")]
    CloseAlreadySettled = 6033,
    #[msg("Daily close date is not today (America/Caracas)")]
    WrongCloseDate = 6034,
    #[msg("Escrow has insufficient funds")]
    InsufficientEscrow = 6035,

    // --- bootstrap / attestations ------------------------------------------
    // Appended after the settlement range on purpose: a code is never
    // renumbered once a build has used it, so new checks extend the enum.
    #[msg("Platform fee basis points must be at most 10_000")]
    InvalidFeeBps = 6036,
    #[msg("Address must not be the default (all-zero) pubkey")]
    InvalidPubkey = 6037,
    #[msg("Verification tier is out of range")]
    InvalidTier = 6038,
    #[msg("Confidence level is out of range")]
    InvalidLevel = 6039,
    #[msg("Attestation expiry must be in the future")]
    InvalidExpiry = 6040,
    #[msg("Cap or limit must be greater than zero")]
    InvalidCap = 6041,

    // --- Pact terms ---------------------------------------------------------
    #[msg("Discount basis points must be at most 10_000")]
    InvalidDiscountBps = 6042,
    #[msg("Term must be at least one day")]
    InvalidTerm = 6043,

    // --- funding / disbursement --------------------------------------------
    #[msg("Funding amount must equal the full Pact amount")]
    InvalidFundingAmount = 6044,

    // --- rail B (off-chain sales) ------------------------------------------
    #[msg("Off-chain sales accept only Pago Movil or cash")]
    InvalidSaleMethod = 6045,

    // --- v4 levels (spec 002 §7.2) ------------------------------------------
    #[msg("Line is locked after a default; an officer must unlock it")]
    LineLocked = 6046,

    // --- v5 market (spec 003 §7.1, append-only) -----------------------------
    #[msg("A purchase order has more lines than the market allows")]
    TooManyOrderLines = 6047,
    #[msg("Supplier profile is missing, not attested or expired")]
    SupplierNotVerified = 6048,
    #[msg("Supplier is frozen or offboarded")]
    SupplierFrozen = 6049,
    #[msg("This borrower kind or repayment mode is not allowed on chain")]
    KindNotAllowed = 6050,
    #[msg("Installment fields do not match the borrower's repayment mode")]
    InstallmentModeMismatch = 6051,

    // --- tests / placeholders ---------------------------------------------
    #[msg("Not implemented yet (pre-hackathon skeleton)")]
    NotImplemented = 6099,
}

// TODO: keep this enum and docs/architecture.md §error codes in sync.
