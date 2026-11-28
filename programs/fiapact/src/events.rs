//! Auditable events.
//!
//! SKELETON ONLY. Every state change emits exactly one event so the funder panel
//! and the audit page can rebuild history from signatures alone (no indexer).
//! Events carry no PII: hashes, amounts, states, roles.

use anchor_lang::prelude::*;

/// Emitted once when the platform config is created.
#[event]
pub struct ConfigInitialized {
    pub authority: Pubkey,
    pub compliance_authority: Pubkey,
    pub usdc_mint: Pubkey,
    pub global_pact_cap: u64,
    pub platform_fee_bps: u16,
    pub at: i64,
}

/// Role of the subject of [`AttestationIssued`]. Append-only encoding.
pub const ROLE_MERCHANT: u8 = 0;
pub const ROLE_FUNDER: u8 = 1;

/// KYC/KYB attestation issued (merchant or funder). No documents, only hashes.
#[event]
pub struct AttestationIssued {
    pub subject: Pubkey,
    /// `ROLE_MERCHANT` or `ROLE_FUNDER`.
    pub role: u8,
    pub tier: u8,
    pub file_hash: [u8; 32],
    pub expires_at: i64,
    pub attestor: Pubkey,
    /// Cap granted by this attestation: `MerchantProfile.cap_per_pact` for a
    /// merchant, `FunderProfile.limit_per_pact` for a funder.
    pub cap_amount: u64,
    /// Merchant confidence level. A funder has no level, so this is `0` there.
    pub level: u8,
    /// Screening verdict. Only a funder is screened, so this is `false` for a
    /// merchant; the attestation itself does not carry a sanctions result.
    pub sanctioned: bool,
    pub at: i64,
}

/// A Pact was created with proposed terms.
#[event]
pub struct PactCreated {
    pub pact: Pubkey,
    pub pact_id: u64,
    pub merchant: Pubkey,
    pub supplier: Pubkey,
    pub invoice_hash: [u8; 32],
    pub amount: u64,
    pub term_days: u16,
    pub discount_bps: u16,
    pub repay_bps: u16,
    pub level: u8,
    /// v4 (spec review §3.1): what the Pact is for. Append-only.
    pub purpose_kind: u8,
    pub at: i64,
}

/// A human confirmed the proposed terms, so the Pact is now listable.
#[event]
pub struct TermsConfirmed {
    pub pact: Pubkey,
    /// The signer that confirmed, always `Pact.terms_attestor`.
    pub terms_attestor: Pubkey,
    pub at: i64,
}

/// A named funder deposited into the Pact escrow.
#[event]
pub struct PactFunded {
    pub pact: Pubkey,
    pub funder: Pubkey,
    pub amount: u64,
    pub at: i64,
}

/// Escrow released to the supplier wallet. This is the disbursement proof.
#[event]
pub struct SupplierPaid {
    pub pact: Pubkey,
    pub supplier: Pubkey,
    pub amount: u64,
    pub at: i64,
}

/// One sale was split: funder share, platform fee, merchant remainder.
#[event]
pub struct SaleSplit {
    pub pact: Pubkey,
    pub nonce: u64,
    pub amount: u64,
    pub method: u8,
    /// Actually transferred to the funder in this instruction.
    pub to_funder: u64,
    /// Actually transferred to the platform fee vault.
    pub fee: u64,
    /// Actually transferred to the merchant: the rest of the sale.
    pub to_merchant: u64,
    pub outstanding_after: u64,
    pub at: i64,
}

/// One rail-B sale was recorded. No tokens moved: the cash already reached the
/// merchant off chain, the obligation is only reserved until the daily close.
#[event]
pub struct SaleRecorded {
    pub pact: Pubkey,
    pub nonce: u64,
    /// Caracas business date (`yyyymmdd`) the sale belongs to.
    pub close_date: u32,
    pub amount: u64,
    pub method: u8,
    /// Funder obligation reserved by this sale.
    pub to_funder: u64,
    pub fee: u64,
    pub at: i64,
}

/// One business day closed for one Pact.
#[event]
pub struct DayClosed {
    pub pact: Pubkey,
    pub close_date: u32,
    /// Gross rail-B sales recorded for this date.
    pub pending_amount: u64,
    /// USDC actually transferred to the funder at close.
    pub pending_funder_amount: u64,
    /// USDC actually transferred to the platform fee vault at close.
    pub pending_fee_amount: u64,
    /// `pending_funder_amount + pending_fee_amount`.
    pub settled_amount: u64,
    pub state: u8,
    /// v4 (spec review §3.2): settled inside its own Caracas day, zero grace.
    pub on_time: bool,
    pub at: i64,
}

/// Line frozen by an officer. New draws and upgrades blocked; incoming
/// repayments may still land.
#[event]
pub struct LineFrozen {
    pub merchant: Pubkey,
    pub pact: Option<Pubkey>,
    pub reason_code: u8,
    pub by: Pubkey,
    pub at: i64,
}

/// Score and level updated after a Pact closes or a close settles.
#[event]
pub struct LevelUpdated {
    pub merchant: Pubkey,
    pub previous_level: u8,
    pub new_level: u8,
    pub on_time_payments: u32,
    pub closed_pacts: u32,
    pub history_hash: [u8; 32],
    pub at: i64,
}

/// Screening verdict recorded for a wallet. A hit never reaches funding.
#[event]
pub struct ScreeningRecorded {
    pub subject: Pubkey,
    pub provider: u8,
    pub verdict: u8,
    pub response_hash: [u8; 32],
    pub at: i64,
}

/// v5 (spec 003 §12, event 18): a supplier was attested. Hashes only, no PII.
#[event]
pub struct SupplierRegistered {
    pub supplier: Pubkey,
    pub category: u8,
    pub verification_hash: [u8; 32],
    pub screening_hash: [u8; 32],
    pub expires_at: i64,
    pub at: i64,
}

/// v5 (spec 003 §12, event 19): the officer changed a supplier status.
#[event]
pub struct SupplierStatusChanged {
    pub supplier: Pubkey,
    pub status: u8,
    pub reason_code: u8,
    pub by: Pubkey,
    pub at: i64,
}

/// v5 (spec 003 §12, event 20): a supplier published a catalog listing.
#[event]
pub struct ListingCreated {
    pub listing: Pubkey,
    pub supplier: Pubkey,
    pub sku_code: [u8; 16],
    pub title_hash: [u8; 32],
    pub unit: u8,
    pub unit_price: u64,
    pub qty_available: u32,
    pub at: i64,
}

/// v4 (spec review §3.3): the officer released a frozen or locked line.
#[event]
pub struct LineReleased {
    pub merchant: Pubkey,
    pub pact: Option<Pubkey>,
    pub unfrozen: bool,
    pub unlocked: bool,
    pub reason_code: u8,
    pub by: Pubkey,
    pub at: i64,
}

/// v4 (spec review §3.3): the officer wrote off a frozen Pact.
#[event]
pub struct PactDefaulted {
    pub pact: Pubkey,
    pub merchant: Pubkey,
    pub by: Pubkey,
    pub reason_code: u8,
    pub at: i64,
}

/// v4 (spec review §3.2): one evaluation of a Pact's on-chain history.
#[event]
pub struct PactEvaluated {
    pub pact: Pubkey,
    pub merchant: Pubkey,
    pub at: i64,
}

/// v4 (spec review §3.2): the borrower's level and limit changed.
#[event]
pub struct LevelChanged {
    pub merchant: Pubkey,
    pub previous_level: u8,
    pub new_level: u8,
    pub limit: u64,
    pub at: i64,
}

/// v4 (spec review §3.2): the line was locked after a default.
#[event]
pub struct LineLocked {
    pub merchant: Pubkey,
    pub at: i64,
}

/// v5 (spec 003 §12, event 21): the market config was created.
#[event]
pub struct MarketInitialized {
    pub ship_window_secs: i64,
    pub confirm_window_secs: i64,
    pub dispute_window_secs: i64,
    pub max_order_lines: u8,
    pub at: i64,
}

/// v5: a borrower opened a single-line purchase order and reserved listing qty.
#[event]
pub struct OrderPlaced {
    pub order: Pubkey,
    pub merchant: Pubkey,
    pub supplier: Pubkey,
    pub pact: Option<Pubkey>,
    pub listing: Pubkey,
    pub listing_version: u32,
    pub qty: u32,
    pub unit_price: u64,
    pub total: u64,
    pub lines_hash: [u8; 32],
    /// 0 borrower, 1 restock agent.
    pub origin: u8,
    pub at: i64,
}

/// v5: the funded Pact escrow moved into the order vault.
#[event]
pub struct OrderEscrowed {
    pub order: Pubkey,
    pub pact: Option<Pubkey>,
    pub amount: u64,
    pub ship_by: i64,
    pub at: i64,
}

/// v5: the supplier shipped, with a hash as its only evidence.
#[event]
pub struct OrderShipped {
    pub order: Pubkey,
    pub supplier: Pubkey,
    pub shipment_hash: [u8; 32],
    pub confirm_by: i64,
    pub at: i64,
}

/// v5: the borrower confirmed delivery.
#[event]
pub struct DeliveryConfirmed {
    pub order: Pubkey,
    pub merchant: Pubkey,
    pub evidence_hash: [u8; 32],
    pub at: i64,
}

/// v5: order money left the order vault for the supplier settlement account.
#[event]
pub struct EscrowReleased {
    pub order: Pubkey,
    pub pact: Option<Pubkey>,
    pub supplier: Pubkey,
    pub amount: u64,
    /// True only when the borrower itself confirmed delivery (spec review §3.5).
    pub by_confirmation: bool,
    pub at: i64,
}

/// v5: order money went back to the funder through the Pact vault.
#[event]
pub struct OrderRefunded {
    pub order: Pubkey,
    pub pact: Option<Pubkey>,
    pub funder: Pubkey,
    pub amount: u64,
    pub at: i64,
}

/// v5: the borrower opened a dispute on a shipped order.
#[event]
pub struct DisputeOpened {
    pub order: Pubkey,
    pub merchant: Pubkey,
    pub reason: u8,
    pub evidence_hash: [u8; 32],
    pub at: i64,
}

/// v5: an officer resolved a dispute all-or-nothing.
#[event]
pub struct DisputeResolved {
    pub order: Pubkey,
    pub merchant: Pubkey,
    /// `0` refunded the funder, `10000` released to the supplier.
    pub supplier_bps: u16,
    pub resolution_hash: [u8; 32],
    pub by: Pubkey,
    pub at: i64,
}
