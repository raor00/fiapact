//! On-chain account layouts for the Fiapact program.
//!
//! SKELETON ONLY. Field lists are the agreed shape from the pre-hackathon pack;
//! every `LEN` constant is a first estimate and must be re-checked with
//! `8 + <serialized size>` before any real deploy (see TODO on each account).
//!
//! HARD RULE: no PII on chain. Only hashes, enums, levels, amounts and dates.

use anchor_lang::prelude::*;

/// Maximum confidence level a merchant can reach. Design value, not regulatory.
pub const MAX_LEVEL: u8 = 5;

/// Maximum verification tier (0..=2). Tier caps are design values, not regulatory.
pub const MAX_TIER: u8 = 2;

// ---------------------------------------------------------------------------
// v4 model enums (spec 002 §3). New types, so no existing variant index moves.
// Under Rafael's option B the v3 account and instruction *names* stay as they are
// (`MerchantProfile`, `register_merchant`, `pay_supplier`, ...); these enums are
// additions. The v4 vocabulary maps: merchant = borrower, supplier = payee.
// ---------------------------------------------------------------------------

/// Who the borrower is (spec 002 §2). Pilot level 1 cap is US$100 for all kinds.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum BorrowerKind {
    Merchant,
    Entrepreneur,
    Individual,
}

/// Which attestation the compliance authority issued: business or person.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum VerificationKind {
    Kyb,
    Kyc,
}

/// Primary income proof used for the level (spec 002 §2).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum IncomeSource {
    PosHistory,
    PaymentLinkHistory,
    SalesRecords,
    PaymentStatements,
    Payroll,
    RecurringTransfers,
}

/// How the borrower repays.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum RepayMode {
    PercentOfIncoming,
    FixedInstallments,
}

/// What the Pact is for: a closed order, an invoice or an accepted quote.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum PurposeKind {
    ClosedOrder,
    Invoice,
    Quote,
}

/// Settlement period of the rail-B close.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum ClosePeriod {
    Daily,
    Weekly,
}

/// Confidence grade, mapped to a letter in the UI (A..D).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum Grade {
    A,
    B,
    C,
    D,
}

/// Lifecycle of a Pact. Only the transitions listed in docs/architecture.md are
/// legal; every instruction re-checks the current state before mutating.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum PactState {
    /// Created, terms proposed, waiting for the human confirmation.
    Draft,
    /// Terms confirmed by a human; visible in the funder marketplace.
    Listed,
    /// Funder deposited USDC into escrow.
    Funded,
    /// Escrow released to the supplier wallet.
    SupplierPaid,
    /// Some sales were split; principal still open.
    Repaying,
    /// Principal and discount fully repaid.
    Repaid,
    /// Missed daily close or missed repayment; new draws blocked.
    Frozen,
    /// Written off by an officer; the funder sees the loss.
    Defaulted,
}

/// Settlement state of one merchant business day (America/Caracas).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum CloseState {
    /// Accumulating `pending_settlement` from Pago Movil / cash sales.
    Open,
    /// Merchant settled the pending total.
    Settled,
    /// Day is over and the pending total was not settled.
    Overdue,
}

/// Payment method recorded on a sale receipt.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum SaleMethod {
    /// Rail A: Solana Pay QR, split atomically in the same transaction.
    SolanaPay,
    /// Rail B: Pago Movil, settled at daily close.
    PagoMovil,
    /// Rail B: cash, settled at daily close.
    Cash,
    /// Rail B: incoming bank transfer, settled at the open close period (v4,
    /// appended by spec 002 section 3; existing indexes do not move).
    BankTransfer,
}

/// Program-wide configuration.
///
/// Seeds: `["config"]`
#[account]
#[derive(InitSpace)]
pub struct Config {
    /// Platform authority: pauses, sets parameters, cannot move Pact funds.
    pub authority: Pubkey,
    /// Compliance officer: issues/revokes attestations and calls `freeze_line`.
    pub compliance_authority: Pubkey,
    /// Devnet USDC mint. Checked on every token CPI.
    pub usdc_mint: Pubkey,
    /// Global kill switch. `true` blocks new Pacts and new funding.
    pub paused: bool,
    /// Global per-Pact cap in USDC base units. Design value, not regulatory.
    pub global_pact_cap: u64,
    /// Platform fee in basis points, taken by `repay_split` / `daily_close`.
    pub platform_fee_bps: u16,
    /// Per-Pact limit for each level, USDC base units (spec 002 §7.2). Index is the
    /// level; `level_limits[0] = 0`. Set by `initialize_platform`; the pilot example
    /// ladder (L1 100 / L2 250 / L3 500) is a design value supplied as an argument,
    /// never hardcoded here. L4-L5 are TBD (Rafael).
    pub level_limits: [u64; 6],
    pub bump: u8,
}
// TODO: `Config::LEN` must be recomputed from the real serialized layout.

/// KYB record for a merchant. Contains no business or personal data.
///
/// Seeds: `["merchant", merchant_owner]`
#[account]
#[derive(InitSpace)]
pub struct MerchantProfile {
    pub owner: Pubkey,
    /// Attestor that signed the KYB attestation.
    pub attestor: Pubkey,
    /// SHA-256 of the KYB file (RIF + salt, never the RIF in the clear).
    pub kyb_hash: [u8; 32],
    /// Verification tier (0..=2). Tier caps are design values.
    pub tier: u8,
    /// Current confidence level (0..=MAX_LEVEL).
    pub level: u8,
    /// Set by `freeze_line`. Blocks new Pacts and level upgrades.
    pub frozen: bool,
    /// Attested cumulative attested sales volume, USDC base units.
    pub attested_gmv: u64,
    /// Per-Pact cap granted by the attestor, USDC base units. Set from the
    /// off-chain review; enforced as `amount <= min(cap_per_pact, Config.global_pact_cap)`.
    pub cap_per_pact: u64,
    /// Attestation expiry, unix seconds.
    pub expires_at: i64,
    // ---- v4 fields (spec 002 §3 / §7.1) ----
    /// Borrower kind. Defaults to `Merchant` for the v3 flow.
    pub kind: BorrowerKind,
    /// Which attestation was issued.
    pub verification: VerificationKind,
    /// SHA-256 of the KYC **or** KYB file, salted. Never the ID in the clear.
    pub verification_hash: [u8; 32],
    /// True only after the off-chain KYC/KYB passed. Flag only, never PII.
    pub kyc_attested: bool,
    /// Primary income proof used for the level.
    pub income_source: IncomeSource,
    /// Attested incoming volume over the review window, USDC base units.
    pub attested_income: u64,
    /// Repayment mode of this borrower.
    pub repay_mode: RepayMode,
    /// Close period; ignored when `repay_mode = FixedInstallments`.
    pub close_period: ClosePeriod,
    /// Current per-Pact limit, always `Config.level_limits[level]` (cached for readers).
    pub limit: u64,
    /// Pacts repaid on time.
    pub on_time_payments: u32,
    /// Closes or installments paid past due.
    pub late_payments: u32,
    /// Pacts fully repaid.
    pub closed_pacts: u32,
    /// Pacts written off.
    pub defaults: u32,
    /// Set on default; blocks new Pacts until an officer review.
    pub locked: bool,
    /// SHA-256 of the off-chain history export (moved from the retired `Score`).
    pub history_hash: [u8; 32],
    pub bump: u8,
}

/// Portable merchant score, readable by any future integration.
///
/// Seeds: `["score", merchant_owner]`
#[account]
#[derive(InitSpace)]
pub struct Score {
    pub merchant: Pubkey,
    pub level: u8,
    pub on_time_payments: u32,
    pub closed_pacts: u32,
    /// SHA-256 of the off-chain history export.
    pub history_hash: [u8; 32],
    pub updated_at: i64,
    pub bump: u8,
}

/// KYC/AML record for a verified funder.
///
/// Seeds: `["funder", funder_owner]`
#[account]
#[derive(InitSpace)]
pub struct FunderProfile {
    pub owner: Pubkey,
    pub attestor: Pubkey,
    /// SHA-256 of the KYC/AML file. No documents on chain.
    pub kyc_hash: [u8; 32],
    /// Source-of-funds hash, sanctions screening receipt hash.
    pub screening_hash: [u8; 32],
    pub tier: u8,
    /// Screening verdict. A hit blocks funding.
    pub sanctioned: bool,
    /// Per-Pact cap for this funder, USDC base units.
    pub limit_per_pact: u64,
    pub screened_at: i64,
    pub expires_at: i64,
    pub bump: u8,
}

/// The central object: one closed order, funded by one named funder.
///
/// Seeds: `["pact", merchant, pact_id.to_le_bytes()]`
#[account]
#[derive(InitSpace)]
pub struct Pact {
    pub pact_id: u64,
    pub merchant: Pubkey,
    /// Set by `fund_pact`. One funder per Pact on this weekend's program.
    pub funder: Pubkey,
    /// Supplier wallet. `pay_supplier` sends the escrow here, never to merchant.
    pub supplier: Pubkey,
    /// SHA-256 of the invoice / closed order. No PII, no line items on chain.
    pub invoice_hash: [u8; 32],
    /// Principal, USDC base units.
    pub amount: u64,
    pub term_days: u16,
    /// Discount in basis points, published as a Pact term.
    pub discount_bps: u16,
    /// Share of each sale routed to the funder, in basis points.
    pub repay_bps: u16,
    pub level: u8,
    pub grade: Grade,
    pub state: PactState,
    pub created_at: i64,
    pub funded_at: i64,
    pub closed_at: i64,
    // ---- v4 fields (spec 002 §3) ----
    /// What this Pact is for.
    pub purpose_kind: PurposeKind,
    /// Installment size in base units; 0 unless `repay_mode = FixedInstallments`.
    pub installment_amount: u64,
    /// Days between installments; 0 unless `repay_mode = FixedInstallments`.
    pub installment_every_days: u16,
    /// Next installment due, unix seconds; 0 unless `FixedInstallments`.
    pub next_due_at: i64,
    /// Attestor signature over the proposed terms.
    pub terms_attestor: Pubkey,
    /// Next sale nonce for this Pact. Starts at 1 and increments on every
    /// recorded sale; a sale must use exactly this value, so a duplicate or an
    /// out-of-order nonce is rejected before any receipt PDA is created.
    pub next_sale_nonce: u64,
    pub bump: u8,
}

/// Escrow accounting for one Pact. The token vault is a separate PDA token
/// account, seeds `["pact-vault", pact]`, owned by the authority PDA
/// `["pact-authority", pact]`.
///
/// Seeds: `["pact-escrow", pact]`
#[account]
#[derive(InitSpace)]
pub struct PactEscrow {
    pub pact: Pubkey,
    /// Mint of the vault. Must equal `Config.usdc_mint`.
    pub mint: Pubkey,
    /// Total ever deposited by the funder, USDC base units.
    pub deposited: u64,
    /// Total released to the supplier.
    pub released_to_supplier: u64,
    /// Total routed back to the funder by sales and daily closes.
    pub repaid: u64,
    /// Remaining funder obligation: principal plus the fixed factoring fee.
    /// It becomes `amount + floor(amount * discount_bps / 10_000)` at funding.
    pub outstanding: u64,
    /// Funder obligation already reserved by rail-B sales that are recorded but
    /// not settled yet. Rail A caps its funder share at
    /// `outstanding - pending_repayment`, so the two rails cannot overcommit the
    /// same obligation. Starts at zero; only `record_offchain_sale` increases it.
    pub pending_repayment: u64,
    pub bump: u8,
}

/// One merchant business day for one Pact.
///
/// Seeds: `["daily-close", pact, close_date.to_le_bytes()]`
#[account]
#[derive(InitSpace)]
pub struct DailyClose {
    pub pact: Pubkey,
    /// Caracas business date encoded as yyyymmdd (UTC-4 fixed offset).
    pub close_date: u32,
    /// Gross rail-B (Pago Movil + cash) sales recorded for this date.
    pub pending_amount: u64,
    /// Funder obligation reserved by those sales. Transferred at close.
    pub pending_funder_amount: u64,
    /// Platform fee accrued on those sales. Transferred at close.
    pub pending_fee_amount: u64,
    /// USDC actually transferred at close: `pending_funder_amount +
    /// pending_fee_amount`. The merchant keeps the gross remainder, because the
    /// cash already reached it off chain.
    pub settled_amount: u64,
    pub state: CloseState,
    /// Number of rail-B receipts aggregated into this close.
    pub sale_count: u32,
    pub opened_at: i64,
    pub settled_at: i64,
    pub bump: u8,
}

/// Unique receipt per sale. Existence of the PDA is the replay guard.
///
/// Seeds: `["sale-receipt", pact, nonce.to_le_bytes()]`
#[account]
#[derive(InitSpace)]
pub struct SaleReceipt {
    pub pact: Pubkey,
    /// Monotonic nonce per Pact. If the PDA exists, the nonce is burned.
    pub nonce: u64,
    pub amount: u64,
    pub method: SaleMethod,
    /// Amount routed to the funder in this sale.
    pub repay_amount: u64,
    /// Amount kept by the platform as fee.
    pub fee_amount: u64,
    pub recorded_at: i64,
    pub bump: u8,
}
