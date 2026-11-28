/**
 * Public surface of the Coco integration components (spec 008 WU-C3/C4).
 *
 * Fiapact screens import from here — `/borrower/checkout`, `/borrower/pact`,
 * `/supplier`, `/funder` — and get the same panel the internal harness renders.
 * Nothing in this barrel touches a rail adapter; the components are presentation
 * plus the SSR-safe transport probe inside `BridgeNotice`.
 *
 * Embedding is meant to look like this, with the intent built by the rail adapter
 * and never by the screen:
 *
 *   import { CocoRailPanel, SimulatedAction } from "@/components/coco";
 *   <CocoRailPanel intent={intent} action={<SimulatedAction ... />} />
 */

export { CocoRailPanel, IntentStatePill } from "./rail-panel";
export type { CocoRailPanelProps } from "./rail-panel";
export { IndicativeQuote, SimulatedAction } from "./simulated-action";
export type { ReceiptRow } from "./simulated-action";
export { BeneficiaryMissing, BeneficiarySummary } from "./beneficiary-summary";
export { BridgeNotice } from "./bridge-notice";
export {
  CocoDisclaimer,
  CocoPilotBar,
  HarnessBanner,
  PilotBadge,
  ReconciledBadge,
  SimulationBadge,
} from "./chrome";
export {
  BENEFICIARY_LABELS,
  CUSTOMER_CHECKOUT_CTA,
  CUSTOMER_CHECKOUT_NOTE,
  CUSTOMER_CHECKOUT_PILL,
  DAILY_CLOSE_CTA,
  ENTITY_LABEL,
  ERROR_COPY,
  HARNESS_BANNER,
  HARNESS_EMBED_NOTE,
  HARNESS_NOTE,
  IN_APP_ONLY_NOTE,
  PROCESSING_NOTE,
  PROCESSING_PENDING_LABEL,
  PRODUCT_IS_FIAPACT,
  RECONCILIATION_PENDING_NOTE,
  RECONCILE_CTA,
  RECONCILE_STEP_NOTE,
  SIMULATED_RECONCILED_BADGE,
  SCREEN_ONLY_NOTICE,
  SUPPLIER_ONLY_NOTE,
  SUPPLIER_PAYOUT_BLOCKED,
  SUPPLIER_PAYOUT_UNVERIFIED,
  UNVERIFIED_BADGE,
} from "./copy";
