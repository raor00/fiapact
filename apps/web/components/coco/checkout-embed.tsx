/**
 * The primary Coco rail, embedded in Fiapact's own borrower checkout
 * (spec 008 §4.1, §13 WU-C6; product constraint, Rafael 2026-11-28).
 *
 * A customer paying by Pago Movil is the documented customer-to-merchant case, so
 * this is the rail the pilot leads with — and it lives *inside* `/borrower/
 * checkout`, in the same screen the shopkeeper already uses. Nothing here opens
 * another app, offers a redirect, or asks for an install; the confirmation is the
 * in-page receipt below the button.
 *
 * Honesty rules this component keeps, in copy and in structure:
 *
 *  - It is a simulation: the pill says `modo piloto simulado` and the receipt
 *    says `En proceso (no se movieron bolívares reales)`.
 *  - It never claims finality. The second step (reconcile) closes the demo and
 *    still reports no real money moved.
 *  - No raw destination and no account identifier; the merchant destination is
 *    the masked fixture, and the only reference on screen is the opaque one.
 *  - It never promises a supplier payout: that leg is blocked until Coco confirms
 *    a business mechanism (spec 008 §4.3).
 */

"use client";

import { CocoRailPanel } from "./rail-panel";
import { BeneficiarySummary } from "./beneficiary-summary";
import { SimulatedAction } from "./simulated-action";
import styles from "./coco.module.css";
import {
  CHECKOUT_ACTIVITY_NOTE,
  CUSTOMER_CHECKOUT_CTA,
  CUSTOMER_CHECKOUT_PILL,
  IN_APP_ONLY_NOTE,
} from "./copy";
import { FIXTURE_BENEFICIARY, formatUsdAmount } from "./view-model";
import type { CocoIntentPreview } from "./view-model";
import { makeOpaqueReference } from "../../lib/rails/coco/intents";
import { formatUsdc } from "../../lib/chain/format";

export type CocoCheckoutEmbedProps = {
  /** SKU of the sale being charged. */
  sku: string;
  /** Human title of the SKU, as the catalog shows it. */
  title: string;
  /** Units in this sale. */
  qty: number;
  /** integer USDC base units (6 decimals) of the whole sale. */
  amountUsdBaseUnits: string;
  /** Pact this sale repays, for the on-screen context. */
  pactRef: string;
  /** What is still owed on that Pact. */
  outstandingBaseUnits: string;
  /** America/Caracas business date (yyyymmdd) resolved on the server. */
  caracasDate: string;
};

export function CocoCheckoutEmbed({
  sku,
  title,
  qty,
  amountUsdBaseUnits,
  pactRef,
  outstandingBaseUnits,
  caracasDate,
}: CocoCheckoutEmbedProps) {
  // Built here, not fetched: the pilot has no live rail, and a preview intent is
  // the exact shape a wired adapter would produce.
  const intent: CocoIntentPreview = {
    intentId: `checkout-${sku}-${qty}`,
    kind: "customer_checkout_pm",
    state: "quoted",
    simulated: true,
    amountUsdBaseUnits,
    indicativeBsMinorUnits: null,
    fxQuoteSource: "unavailable",
    opaqueReference: makeOpaqueReference(`VENTA-${sku}`),
    solanaEntityRef: sku,
    caracasDate,
    beneficiary: null,
    activityNote: CHECKOUT_ACTIVITY_NOTE,
  };

  return (
    <CocoRailPanel
      intent={intent}
      title="Pago Móvil vía Coco"
      trailLink={false}
      context={
        <div>
          <span className={styles.fieldLabel}>Venta que estás cobrando</span>
          <p className={styles.cardTitle} style={{ margin: 0 }}>
            {qty} × {title}
          </p>
          <p className={styles.noteText}>
            Total {formatUsdc(amountUsdBaseUnits)} de prueba · una parte abona sola al Pact #
            {pactRef}, donde faltan {formatUsdc(outstandingBaseUnits)}.
          </p>
        </div>
      }
      beneficiary={<BeneficiarySummary beneficiary={FIXTURE_BENEFICIARY} />}
      action={
        <SimulatedAction
          cta={CUSTOMER_CHECKOUT_CTA}
          receiptTitle="Cobro simulado del cliente"
          rows={[
            { label: "Producto", value: `${qty} × ${title}` },
            { label: "Monto", value: formatUsdAmount(amountUsdBaseUnits) },
            { label: "Referencia", value: intent.opaqueReference },
            { label: "Pact", value: `#${pactRef}` },
          ]}
          activityNote={intent.activityNote}
          activityLabel="Aviso que verías en tu cuenta de Coco"
          testDataNote="Esto es una demostración del piloto: no se cobró nada y el aviso no se envía. El pago al proveedor no está incluido y sigue bloqueado."
        />
      }
    >
      <p className={styles.noteText}>{CUSTOMER_CHECKOUT_PILL}</p>
      <p className={styles.noteText}>{IN_APP_ONLY_NOTE}</p>
    </CocoRailPanel>
  );
}
