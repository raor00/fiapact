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
    /// v5 (spec 003 §5.7, appended): the Pact funds one supplier catalog order.
    CatalogOrder,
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
    /// v5 (spec 003 §5.7, appended): the supplier never shipped and the money
    /// went back to the funder.
    Cancelled,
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
    /// Verification tier (0..=2). Tier caps are design values.
    pub tier: u8,
    /// Current confidence level (0..=MAX_LEVEL).
    pub level: u8,
    /// Set by `freeze_line`. Blocks new Pacts and level upgrades.
    pub frozen: bool,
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
    /// Pacts whose delivery the borrower confirmed (v5, spec review §3.1).
    pub confirmed_deliveries: u32,
    /// Disputes this borrower opened.
    pub disputes_opened: u32,
    /// Disputes this borrower lost.
    pub disputes_lost: u32,
    /// Purchase orders opened, used as the PO index seed.
    pub po_count: u32,
    /// Set on default; blocks new Pacts until an officer review.
    pub locked: bool,
    /// SHA-256 of the off-chain history export (moved from the retired `Score`).
    pub history_hash: [u8; 32],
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
    /// The purchase order this catalog Pact funds, set by `create_order`
    /// (v5, spec review §3.1). `None` for every non-catalog Pact.
    pub order: Option<Pubkey>,
    /// True once any close or installment was settled past its deadline.
    pub has_late_close: bool,
    /// Terminal evaluation already applied by `evaluate_pact`.
    pub evaluated: bool,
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
    /// True when the close settled inside its Caracas day (spec review §3.2).
    pub on_time: bool,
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
    /// True once this receipt was consumed as the verified proof of a SKU sale
    /// (v5, spec review §3.6.2). A receipt can tag one SKU sale, ever.
    pub sku_tagged: bool,
    pub bump: u8,
}

// ---------------------------------------------------------------------------
// v5 market enums (spec 003 §5, append-only; new types so no index moves)
// ---------------------------------------------------------------------------

/// Supplier category shown in the catalog.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum SupplierCategory {
    Accessories,
    Groceries,
    Packaging,
    Ingredients,
    Tools,
    Education,
    Parts,
    Other,
}

/// Supplier lifecycle. `Frozen` blocks new orders; `Offboarded` is terminal.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum SupplierStatus {
    Active,
    Frozen,
    Offboarded,
}

/// Unit a listing is priced in.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum ListingUnit {
    Unit,
    Pack,
    Kg,
    Box,
    Seat,
    Hour,
}

/// Who opened the purchase order.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum OrderOrigin {
    Borrower,
    RestockAgent,
}

/// Purchase-order lifecycle (spec 003 §6).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum OrderState {
    Draft,
    Escrowed,
    Shipped,
    Released,
    Disputed,
    Refunded,
    Split,
    Cancelled,
}

/// Reason a dispute was opened.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum DisputeReason {
    NotAsDescribed,
    Damaged,
    NotDelivered,
    WrongItem,
    Other,
}

/// Where the restock agent's money comes from. `SalesReserve` is the MVP;
/// `PactLine` is roadmap only (spec 003 §11.6).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum RestockFunding {
    SalesReserve,
    PactLine,
}

/// How a dispute ended (spec 003 §5.4, spec review §3.5). Appended type.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum DisputeResolution {
    /// No decision yet.
    None,
    /// The borrower won: every unit of the order went back to the funder.
    Refunded,
    /// The supplier won: every unit of the order was released.
    Released,
}

/// One dispute over one purchase order (spec 003 §5.4). No PII: hashes only.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub struct DisputeRecord {
    /// 0 none, 1 borrower. Supplier-opened disputes are cut (spec review §3.5).
    pub opened_by: u8,
    pub reason: DisputeReason,
    pub evidence_hash: [u8; 32],
    pub opened_at: i64,
    pub resolution: DisputeResolution,
    /// `0` refunded the funder, `10000` released to the supplier, and nothing in
    /// between is accepted (spec review §3.5).
    pub supplier_bps: u16,
    /// Officer that resolved it; all zeros while the dispute is open.
    pub resolver: Pubkey,
    pub resolution_hash: [u8; 32],
}

impl DisputeRecord {
    /// The empty record: no dispute was ever opened on this order.
    pub const UNSET: DisputeRecord = DisputeRecord {
        opened_by: 0,
        reason: DisputeReason::Other,
        evidence_hash: [0u8; 32],
        opened_at: 0,
        resolution: DisputeResolution::None,
        supplier_bps: 0,
        resolver: Pubkey::new_from_array([0u8; 32]),
        resolution_hash: [0u8; 32],
    };
}

/// Market-wide configuration, separate from the v3 `Config` on purpose
/// (spec 003 §5.1: adding fields to the deployed `Config` would be a layout break).
///
/// Seeds: `["market-config"]`
#[account]
#[derive(InitSpace)]
pub struct MarketConfig {
    /// Time a supplier has to ship after escrow. Design value TBD; the demo uses
    /// a short fixture window.
    pub ship_window_secs: i64,
    /// Time the borrower has to confirm or dispute after `mark_shipped`.
    pub confirm_window_secs: i64,
    /// Time after shipping in which a dispute may be opened.
    pub dispute_window_secs: i64,
    /// Global kill switch for every restock agent.
    pub agents_paused: bool,
    /// Maximum lines per purchase order. The MVP catalog is single-line
    /// (spec review §3.5); `create_order` enforces exactly this value.
    pub max_order_lines: u8,
    pub bump: u8,
}

/// Maximum order lines the MVP accepts: one (spec review §3.5). Multi-line
/// orders are roadmap, so the program rejects any other configured value.
pub const MAX_ORDER_LINES: u8 = 1;

/// What an officer does to a line (spec review §3.3).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum FreezeAction {
    Freeze,
    Release,
    WriteOff,
}

/// One catalog item offered by a supplier (spec 003 §5.3). No PII, no photos:
/// the title and photo live off chain behind `title_hash`.
///
/// Seeds: `["listing", supplier, listing_index]`
#[account]
#[derive(InitSpace)]
pub struct Listing {
    pub supplier: Pubkey,
    /// Short public code, ASCII, no PII.
    pub sku_code: [u8; 16],
    /// SHA-256 of the off-chain title + photo + description.
    pub title_hash: [u8; 32],
    pub unit: ListingUnit,
    /// Price per unit, stablecoin base units.
    pub unit_price: u64,
    /// Units available. Reserved by an order, restored on refund or cancel.
    pub qty_available: u32,
    pub min_order_qty: u32,
    /// Shown to the borrower; the order's `ship_by` is capped by the market window.
    pub lead_time_hours: u16,
    pub active: bool,
    /// Bumped by `update_listing`; a PO keeps the version it was priced at.
    pub version: u32,
    pub bump: u8,
}

/// KYB record for a supplier in the catalog (spec 003 §5.2). Hashes only, no PII.
///
/// Seeds: `["supplier", owner]`
#[account]
#[derive(InitSpace)]
pub struct SupplierProfile {
    /// Supplier's signing wallet.
    pub owner: Pubkey,
    /// Supplier's token account on `Config.usdc_mint`: the only release target.
    pub settlement: Pubkey,
    /// Compliance authority that attested this supplier.
    pub attestor: Pubkey,
    /// SHA-256 of the KYB file, salted.
    pub verification_hash: [u8; 32],
    /// SHA-256 of the sanctions/PEP/wallet screening record.
    pub screening_hash: [u8; 32],
    /// Flag only: true after the off-chain KYB passed.
    pub kyb_attested: bool,
    pub category: SupplierCategory,
    pub status: SupplierStatus,
    pub orders_released: u32,
    pub orders_refunded_not_shipped: u32,
    pub cancellations: u32,
    pub disputes_against: u32,
    pub disputes_lost: u32,
    /// Next listing index seed (spec 003 §5.3).
    pub listing_count: u16,
    /// KYB expiry, unix seconds.
    pub expires_at: i64,
    pub bump: u8,
}

/// One purchase order for one listing (spec 003 §5.4, single-line verdict of
/// spec review §3.5). The single line is inlined: `listing`, `listing_version`,
/// `qty` and `unit_price`. There is no lines array and no `remaining_accounts`.
///
/// Seeds: `["po", merchant_owner, po_index.to_le_bytes()]`
#[account]
#[derive(InitSpace)]
pub struct PurchaseOrder {
    /// Borrower that owns the order and is the only account allowed to confirm,
    /// dispute or (through the crank) receive the goods.
    pub merchant: Pubkey,
    /// Supplier wallet that signs `mark_shipped`. Copied from the profile.
    pub supplier: Pubkey,
    /// Copied from `SupplierProfile.settlement` at creation: the only release
    /// destination this order will ever accept.
    pub supplier_settlement: Pubkey,
    /// The catalog Pact this order was opened for. `None` is reserved for the
    /// restock agent path (WU-3).
    pub pact: Option<Pubkey>,
    pub origin: OrderOrigin,
    /// Where a refund returns the money. For a catalog order this is the Pact
    /// vault, and the Pact vault hands it to the funder in the same instruction.
    pub source_vault: Pubkey,
    // ---- the single line (spec review §3.5) ----
    pub listing: Pubkey,
    /// Listing version this order was priced at. A later price change never
    /// rewrites an open order.
    pub listing_version: u32,
    pub qty: u32,
    /// Copied price per unit, stablecoin base units.
    pub unit_price: u64,
    /// `sha256(listing || listing_version || qty || unit_price)`, 48-byte
    /// preimage. It must equal `Pact.invoice_hash` for a catalog order.
    pub lines_hash: [u8; 32],
    /// `qty * unit_price`, checked math.
    pub total: u64,
    pub state: OrderState,
    pub created_at: i64,
    pub escrowed_at: i64,
    pub shipped_at: i64,
    pub closed_at: i64,
    /// Ship deadline: escrow time plus `min(lead_time_hours, ship window)`.
    pub ship_by: i64,
    /// Confirm-or-dispute deadline, set by `mark_shipped`; 0 before shipping.
    pub confirm_by: i64,
    /// Supplier's shipment proof hash; all zeros means none supplied.
    pub shipment_hash: [u8; 32],
    /// Borrower's delivery proof hash; all zeros means none supplied.
    pub evidence_hash: [u8; 32],
    /// Units actually released to the supplier.
    pub released_amount: u64,
    /// Units actually refunded to the funder.
    pub refunded_amount: u64,
    /// True only when the borrower itself confirmed delivery. A release through
    /// the confirm-window timeout or a dispute never sets it (spec review §3.5),
    /// and `evaluate_pact` only levels up on this flag.
    pub released_by_confirmation: bool,
    /// Per-borrower index used as the PDA seed, copied from `po_count`.
    pub po_index: u32,
    pub dispute: DisputeRecord,
    pub bump: u8,
    pub vault_bump: u8,
}

/// Units a borrower holds, per listing (spec 003 §5.5). Created by the first
/// confirmed delivery and consumed by the restock agent in WU-3.
///
/// Seeds: `["inventory", merchant_owner, listing]`
#[account]
#[derive(InitSpace)]
pub struct InventoryPosition {
    pub borrower: Pubkey,
    pub listing: Pubkey,
    /// Units delivered and not yet sold.
    pub on_hand: u32,
    /// Units sold since the last restock order.
    pub sold_since_restock: u32,
    /// Same counter, verified-sales only, so a policy with
    /// `require_verified_sales` can cap a reorder honestly (spec review §3.6).
    pub sold_verified_since_restock: u32,
    /// Lifetime units sold through rail A (QR / Solana Pay receipt).
    pub sold_verified: u64,
    /// Lifetime units declared through rail B (Pago Movil / cash).
    pub sold_declared: u64,
    /// Lifetime units confirmed as delivered.
    pub delivered_total: u64,
    /// Sales recorded beyond what was delivered, a red flag on the audit page.
    pub oversold: u32,
    /// Units in orders that are escrowed or shipped, so a reorder cannot double
    /// count them.
    pub open_order_qty: u32,
    pub bump: u8,
}

/// Canonical single-line order hash (spec review §3.5):
/// `sha256(listing || listing_version_le || qty_le || unit_price_le)`.
///
/// 48-byte preimage, identical on chain and in the SDK/audit reader, so a
/// catalog Pact proves from the hash alone which line it funds.
pub fn order_lines_hash(
    listing: Pubkey,
    listing_version: u32,
    qty: u32,
    unit_price: u64,
) -> [u8; 32] {
    solana_sha256_hasher::hashv(&[
        listing.as_ref(),
        &listing_version.to_le_bytes(),
        &qty.to_le_bytes(),
        &unit_price.to_le_bytes(),
    ])
    .to_bytes()
}

#[cfg(test)]
mod enum_index_tests {
    //! Enum indexes are append-only (spec 003 §5). These assertions are the guard:
    //! if a variant is inserted instead of appended, this test fails.

    use super::*;

    #[test]
    fn pact_state_indexes_are_stable() {
        assert_eq!(PactState::Draft as u8, 0);
        assert_eq!(PactState::Listed as u8, 1);
        assert_eq!(PactState::Funded as u8, 2);
        assert_eq!(PactState::SupplierPaid as u8, 3);
        assert_eq!(PactState::Repaying as u8, 4);
        assert_eq!(PactState::Repaid as u8, 5);
        assert_eq!(PactState::Frozen as u8, 6);
        assert_eq!(PactState::Defaulted as u8, 7);
        assert_eq!(PactState::Cancelled as u8, 8);
    }

    #[test]
    fn purpose_and_sale_enums_are_stable() {
        assert_eq!(PurposeKind::ClosedOrder as u8, 0);
        assert_eq!(PurposeKind::Invoice as u8, 1);
        assert_eq!(PurposeKind::Quote as u8, 2);
        assert_eq!(PurposeKind::CatalogOrder as u8, 3);
        assert_eq!(SaleMethod::SolanaPay as u8, 0);
        assert_eq!(SaleMethod::PagoMovil as u8, 1);
        assert_eq!(SaleMethod::Cash as u8, 2);
        assert_eq!(SaleMethod::BankTransfer as u8, 3);
        assert_eq!(CloseState::Open as u8, 0);
        assert_eq!(CloseState::Settled as u8, 1);
        assert_eq!(CloseState::Overdue as u8, 2);
    }

    #[test]
    fn market_enums_are_stable() {
        assert_eq!(OrderState::Draft as u8, 0);
        assert_eq!(OrderState::Escrowed as u8, 1);
        assert_eq!(OrderState::Shipped as u8, 2);
        assert_eq!(OrderState::Released as u8, 3);
        assert_eq!(OrderState::Disputed as u8, 4);
        assert_eq!(OrderState::Refunded as u8, 5);
        assert_eq!(OrderState::Split as u8, 6);
        assert_eq!(OrderState::Cancelled as u8, 7);
        assert_eq!(OrderOrigin::Borrower as u8, 0);
        assert_eq!(OrderOrigin::RestockAgent as u8, 1);
        assert_eq!(DisputeResolution::None as u8, 0);
        assert_eq!(DisputeResolution::Refunded as u8, 1);
        assert_eq!(DisputeResolution::Released as u8, 2);
        assert_eq!(MAX_ORDER_LINES, 1);
    }

    #[test]
    fn order_lines_hash_is_the_canonical_48_byte_preimage() {
        // Fixed vector: the SDK and the audit page must produce the same digest.
        let listing = Pubkey::new_from_array([7u8; 32]);
        let preimage: [u8; 48] = {
            let mut data = [0u8; 48];
            data[0..32].copy_from_slice(listing.as_ref());
            data[32..36].copy_from_slice(&3u32.to_le_bytes());
            data[36..40].copy_from_slice(&40u32.to_le_bytes());
            data[40..48].copy_from_slice(&2_500_000u64.to_le_bytes());
            data
        };

        let expected = solana_sha256_hasher::hash(&preimage).to_bytes();
        assert_eq!(order_lines_hash(listing, 3, 40, 2_500_000), expected);
    }
}
