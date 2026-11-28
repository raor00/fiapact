/**
 * The event vocabulary of the dynamic layer (spec 009 §3 D1).
 *
 * `CanonicalEvent` is closed on purpose: it lists the 29 events the deployed
 * program actually emits, transcribed from `programs/fiapact/src/events.rs` and
 * `target/idl/fiapact.json` on 2026-11-28. A name the program cannot emit must
 * not be representable here, or the UI could claim a chain fact that never
 * existed (spec 009 §2 rule 6, spec 006 C1).
 *
 * The restock agent and the SKU counters were never built on chain: there is no
 * `revoke_restock_policy`, no `set_agents_paused` and no `SkuSold` event. Their
 * feedback therefore travels as a `LocalFeedbackKey` — a clearly non-canonical,
 * kebab-case key that the bus accepts only with `source: "simulated"`.
 */

import type { MoneyTrailLeg } from "../chain/types";

/** Exactly the events of the deployed program, nothing else. */
export const CANONICAL_EVENTS = [
  "AttestationIssued",
  "ConfigInitialized",
  "DayClosed",
  "DeliveryConfirmed",
  "DisputeOpened",
  "DisputeResolved",
  "EscrowReleased",
  "LevelChanged",
  "LevelUpdated",
  "LineFrozen",
  "LineLocked",
  "LineReleased",
  "ListingCreated",
  "MarketInitialized",
  "OrderEscrowed",
  "OrderPlaced",
  "OrderRefunded",
  "OrderShipped",
  "PactCreated",
  "PactDefaulted",
  "PactEvaluated",
  "PactFunded",
  "SaleRecorded",
  "SaleSplit",
  "ScreeningRecorded",
  "SupplierPaid",
  "SupplierRegistered",
  "SupplierStatusChanged",
  "TermsConfirmed",
] as const;

export type CanonicalEvent = (typeof CANONICAL_EVENTS)[number];

const CANONICAL_SET: ReadonlySet<string> = new Set(CANONICAL_EVENTS);

export function isCanonicalEvent(value: string): value is CanonicalEvent {
  return CANONICAL_SET.has(value);
}

/**
 * Feedback the pilot can only simulate. Kebab case on purpose: no reader can
 * mistake these for an Anchor event name, and the bus rejects a `chain` source
 * for every one of them.
 */
export const LOCAL_FEEDBACK_KEYS = [
  "restock-policy-set",
  "restock-policy-revoked",
  "agents-paused",
  "reserve-funded",
] as const;

export type LocalFeedbackKey = (typeof LOCAL_FEEDBACK_KEYS)[number];

const LOCAL_FEEDBACK_SET: ReadonlySet<string> = new Set(LOCAL_FEEDBACK_KEYS);

export function isLocalFeedbackKey(value: string): value is LocalFeedbackKey {
  return LOCAL_FEEDBACK_SET.has(value);
}

export type UiEventName = CanonicalEvent | LocalFeedbackKey;

/** Same five origins the audit ledger already uses. */
export type UiOrigin = MoneyTrailLeg["origin"];

/**
 * `simulated` = the adapter answered `status: "simulated"` (fixture mode, or a
 * live action the pilot cannot sign). `chain` = decoded from an RPC log.
 */
export type UiEventSource = "chain" | "simulated";

export type UiEvent = {
  /** `${signature}:${index}` for a decoded event, `sim:${n}` for a simulated one. */
  id: string;
  name: UiEventName;
  pactRef?: string;
  orderRef?: string;
  origin: UiOrigin;
  /** Already formatted by `lib/chain/format`; never a number to do math with. */
  amount?: string;
  /** Ops and audit only. Never rendered on a borrower surface. */
  signature?: string;
  source: UiEventSource;
  at: number;
};

const ORIGINS: ReadonlySet<string> = new Set<UiOrigin>([
  "quien-pide",
  "proveedor",
  "fondeador",
  "oficial",
  "agente",
]);

export function isUiOrigin(value: string): value is UiOrigin {
  return ORIGINS.has(value);
}
