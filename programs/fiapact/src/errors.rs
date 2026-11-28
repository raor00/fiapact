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

    // --- canonical numbering (specs/003-execution-review.md §4.3) -----------
    // `6000..=6046` and `6099` are frozen. Everything below follows the design
    // authority exactly: v4 is 6047..=6050, v5 catalog/escrow 6051..=6073, v5
    // restock agent 6074..=6088. One local code sits at 6089 (see the note).
    #[msg("Line is locked after a default; an officer must unlock it")]
    LineLocked = 6046,

    // v4 (6047..=6050)
    #[msg("This borrower kind or repayment mode is not allowed on chain")]
    KindNotAllowed = 6047,
    #[msg("This purpose is not allowed for this borrower kind")]
    PurposeNotAllowed = 6048,
    #[msg("Installment fields do not match the borrower's repayment mode")]
    InstallmentModeMismatch = 6049,
    #[msg("The level limit ladder is invalid")]
    InvalidLevelLimits = 6050,

    // v5 catalog / escrow (6051..=6073)
    #[msg("Supplier profile is missing, not attested or expired")]
    SupplierNotVerified = 6051,
    #[msg("Supplier is frozen or offboarded")]
    SupplierFrozen = 6052,
    #[msg("Listing is not active")]
    ListingInactive = 6053,
    #[msg("The listing does not belong to this supplier")]
    ListingSupplierMismatch = 6054,
    #[msg("Not enough units available on the listing")]
    InsufficientListingQty = 6055,
    #[msg("Quantity is below the listing minimum order quantity")]
    BelowMinOrderQty = 6056,
    #[msg("Order total does not match the Pact amount")]
    OrderTotalMismatch = 6057,
    #[msg("Order lines hash does not match the Pact purpose hash")]
    OrderHashMismatch = 6058,
    #[msg("A catalog Pact is paid through the order escrow, not pay_supplier")]
    UseOrderEscrow = 6059,
    #[msg("Purchase order is not in the required state")]
    WrongOrderState = 6060,
    #[msg("The ship window has already closed")]
    ShipWindowClosed = 6061,
    #[msg("The ship window is still open")]
    ShipWindowOpen = 6062,
    #[msg("The confirm window has already closed")]
    ConfirmWindowClosed = 6063,
    #[msg("The confirm window is still open")]
    ConfirmWindowOpen = 6064,
    #[msg("Signer is not the order borrower")]
    NotOrderBorrower = 6065,
    #[msg("Signer is not the order supplier")]
    NotOrderSupplier = 6066,
    #[msg("A dispute is not allowed in this state or window")]
    DisputeNotAllowed = 6067,
    #[msg("The dispute award must be all to the supplier or all back")]
    InvalidAward = 6068,
    #[msg("Refund destination is not the order source vault")]
    WrongRefundDestination = 6069,
    #[msg("Release destination is not the supplier settlement account")]
    WrongReleaseDestination = 6070,
    #[msg("A borrower cannot buy from herself")]
    SelfDealing = 6071,
    #[msg("A market window is invalid")]
    InvalidWindow = 6072,
    #[msg("The Pact is already linked to an order")]
    OrderAlreadyLinked = 6073,

    // v5 restock agent (6074..=6088)
    #[msg("The restock policy is not active")]
    PolicyInactive = 6074,
    #[msg("The restock policy was revoked")]
    PolicyRevoked = 6075,
    #[msg("Restock agents are paused")]
    AgentsPaused = 6076,
    #[msg("Signer is not the policy agent")]
    NotPolicyAgent = 6077,
    #[msg("This listing is not part of the policy")]
    ListingNotInPolicy = 6078,
    #[msg("Stock is above the reorder point")]
    AboveReorderPoint = 6079,
    #[msg("Restock quantity exceeds what actually sold")]
    RestockExceedsSold = 6080,
    #[msg("Per-order cap exceeded")]
    PerOrderCapExceeded = 6081,
    #[msg("Daily cap exceeded")]
    DailyCapExceeded = 6082,
    #[msg("Too many open orders")]
    OpenOrdersExceeded = 6083,
    #[msg("A policy cap cannot exceed the borrower's level limit")]
    CapAboveLevelLimit = 6084,
    #[msg("The restock reserve does not hold enough")]
    InsufficientReserve = 6085,
    #[msg("This receipt was already used to tag a SKU sale")]
    ReceiptAlreadyTagged = 6086,
    #[msg("Only verified sales count for this policy")]
    UnverifiedSale = 6087,
    #[msg("The restock agent cannot act for this borrower kind")]
    KindNotAllowedForAgent = 6088,

    // Local code for the single-line MVP cut (spec review §3.5). It is NOT part
    // of the canonical table because the canonical design has no multi-line order;
    // it exists so the one-line rule fails loudly instead of silently truncating.
    #[msg("A purchase order has more lines than this MVP allows (1)")]
    TooManyOrderLines = 6089,

    // --- tests / placeholders ---------------------------------------------
    #[msg("Not implemented yet (pre-hackathon skeleton)")]
    NotImplemented = 6099,
}

// TODO: keep this enum and docs/architecture.md §error codes in sync.
