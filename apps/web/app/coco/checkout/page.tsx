/**
 * /coco/checkout — the PRIMARY case: a customer pays a sale inside Fiapact
 * (product constraint 2026-11-28; spec 008 §6.2 #2).
 *
 * The intent is `customer_checkout_pm`: the payer is whoever holds the phone, the
 * money movement belongs to the sale, and there is no beneficiary and no personal
 * data anywhere in it. The very same component is embedded on
 * `/borrower/checkout`; here it is only exercised, with the internal banner above
 * it so nobody mistakes the bench for the product.
 */

import { PilotBadge } from "../../../components/coco/chrome";
import { BridgeNotice } from "../../../components/coco/bridge-notice";
import styles from "../../../components/coco/coco.module.css";
import {
  CHECKOUT_ACTIVITY_NOTE,
  CUSTOMER_CHECKOUT_CTA,
  CUSTOMER_CHECKOUT_NOTE,
  CUSTOMER_CHECKOUT_PILL,
  IN_APP_ONLY_NOTE,
} from "../../../components/coco/copy";
import { CocoRailPanel } from "../../../components/coco/rail-panel";
import { SimulatedAction } from "../../../components/coco/simulated-action";
import { formatUsdAmount } from "../../../components/coco/view-model";
import type { CocoIntentPreview } from "../../../components/coco/view-model";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatUsdc } from "../../../lib/chain/format";
import { makeOpaqueReference } from "../../../lib/rails/coco/intents";
import { caracasDateFor } from "../../../lib/rails/coco/simulated-adapter";

export const metadata = {
  title: "Cobro al cliente",
};

export default async function CocoCheckoutPage() {
  const adapter = getChainAdapter();
  const [listings, profile, nowUnix] = await Promise.all([
    adapter.listListings(),
    adapter.getBorrowerProfile(),
    adapter.now(),
  ]);

  const listing =
    listings.find((item) => item.sku === "FRS-IP13-SIL") ??
    listings.find((item) => item.category === "Accesorios") ??
    listings[0] ??
    null;

  const preview: CocoIntentPreview | null = listing
    ? {
        intentId: "customer-checkout-preview",
        kind: "customer_checkout_pm",
        state: "quoted",
        simulated: true,
        amountUsdBaseUnits: listing.unitPriceBaseUnits,
        indicativeBsMinorUnits: null,
        fxQuoteSource: "unavailable",
        opaqueReference: makeOpaqueReference(`VENTA-${listing.sku}`),
        solanaEntityRef: listing.sku,
        caracasDate: caracasDateFor(nowUnix),
        beneficiary: null,
        activityNote: CHECKOUT_ACTIVITY_NOTE,
      }
    : null;

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Cobro al cliente</h1>
        <p className={styles.subtitle}>
          Caso principal: el cliente paga esta venta sin salir de Fiapact. En el piloto ninguna
          confirmación es definitiva y no se mueve dinero real.
        </p>
      </div>

      <BridgeNotice />

      {preview && listing ? (
        <CocoRailPanel
          intent={preview}
          title="Pago de esta venta"
          context={
            <div>
              <span className={styles.fieldLabel}>Producto</span>
              <p className={styles.cardTitle} style={{ margin: 0 }}>
                {listing.title}
              </p>
              <p className={styles.noteText}>
                Precio de hoy {formatUsdc(listing.unitPriceBaseUnits)} por unidad · quedan{" "}
                {listing.qtyAvailable} · {listing.supplierLabel}
              </p>
              <p className={styles.noteText}>
                Comercio: {profile.businessLabel} (ficticio). Una parte de cada venta se abona al
                Pact automáticamente.
              </p>
            </div>
          }
          action={
            <SimulatedAction
              cta={CUSTOMER_CHECKOUT_CTA}
              receiptTitle="Pago en piloto"
              rows={[
                { label: "Producto", value: listing.title },
                { label: "Cantidad", value: "1" },
                { label: "Monto", value: formatUsdAmount(listing.unitPriceBaseUnits) },
                { label: "Comercio", value: profile.businessLabel },
              ]}
              activityNote={preview.activityNote}
              activityLabel="Aviso que verías en tu cuenta de Coco"
              testDataNote="No se cobró nada: el cobro real del cliente se activa solo con autorización del equipo, dentro de Fiapact."
            />
          }
        >
          <PilotBadge>{CUSTOMER_CHECKOUT_PILL}</PilotBadge>
          <p className={styles.noteText}>{CUSTOMER_CHECKOUT_NOTE}</p>
          <p className={styles.noteText}>{IN_APP_ONLY_NOTE}</p>
        </CocoRailPanel>
      ) : (
        <p className={styles.empty}>
          <span className={styles.emptyTitle}>No hay nada para cobrar hoy</span>
          Cuando tengas un producto disponible, aparece aquí con su precio de prueba.
        </p>
      )}

      <p className={styles.noteText}>
        El cobro en efectivo o por Pago Móvil de tu cliente se declara aparte, en el cierre del día.
      </p>
    </div>
  );
}
