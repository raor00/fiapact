/**
 * /coco/checkout — Rail A, a counter sale paid from the phone (spec 008 §6.2 #2).
 *
 * The pilot keeps this unmistakably simulated: the customer payment, the split
 * toward the Pact and the activity notice are previewed, never executed. The
 * screen shows one product, one amount and one action, because that is all a
 * shopkeeper can look at while a customer waits.
 */

import { PilotBadge } from "../../../components/coco/chrome";
import { BridgeNotice } from "../../../components/coco/bridge-notice";
import styles from "../../../components/coco/coco.module.css";
import { CHECKOUT_SIMULATED, checkoutActivityNote } from "../../../components/coco/copy";
import { PaymentIntentCard } from "../../../components/coco/payment-intent-card";
import { SimulatedAction } from "../../../components/coco/simulated-action";
import { formatUsdAmount } from "../../../components/coco/view-model";
import type { CocoIntentPreview } from "../../../components/coco/view-model";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatUsdc } from "../../../lib/chain/format";
import { makeOpaqueReference } from "../../../lib/rails/coco/intents";
import { caracasDateFor } from "../../../lib/rails/coco/simulated-adapter";

export const metadata = {
  title: "Cobrar venta",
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
        intentId: "checkout-preview",
        kind: "borrower_qr_sale",
        state: "quoted",
        simulated: true,
        amountUsdBaseUnits: listing.unitPriceBaseUnits,
        indicativeBsMinorUnits: null,
        fxQuoteSource: "unavailable",
        opaqueReference: makeOpaqueReference(`VENTA-${listing.sku}`),
        solanaEntityRef: listing.sku,
        caracasDate: caracasDateFor(nowUnix),
        beneficiary: null,
        activityNote: checkoutActivityNote(),
      }
    : null;

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Cobrar venta</h1>
        <p className={styles.subtitle}>
          Tu cliente paga desde el teléfono y una parte vuelve sola al Pact. En el piloto todo es
          simulado.
        </p>
      </div>

      <BridgeNotice />

      {preview && listing ? (
        <PaymentIntentCard
          preview={preview}
          action={
            <SimulatedAction
              cta="Cobrar venta (simulado)"
              receiptTitle="Venta simulada"
              rows={[
                { label: "Producto", value: listing.title },
                { label: "Cantidad", value: "1" },
                { label: "Monto", value: formatUsdAmount(listing.unitPriceBaseUnits) },
                { label: "Comercio", value: profile.businessLabel },
              ]}
              activityNote={preview.activityNote}
              activityLabel="Aviso que verías en tu cuenta de Coco"
              testDataNote="No se cobró nada: en el piloto el cobro real desde Coco se activa solo con autorización del equipo."
            />
          }
        >
          <div className={styles.stack}>
            <div>
              <span className={styles.fieldLabel}>Producto</span>
              <p className={styles.cardTitle} style={{ margin: 0 }}>
                {listing.title}
              </p>
              <p className={styles.noteText}>
                Precio de hoy {formatUsdc(listing.unitPriceBaseUnits)} por unidad · quedan{" "}
                {listing.qtyAvailable} · {listing.supplierLabel}
              </p>
            </div>
            <p className={styles.noteText}>
              Una parte de cada venta se abona al Pact automáticamente; tú solo cobras como
              siempre.
            </p>
            <PilotBadge>{CHECKOUT_SIMULATED}</PilotBadge>
          </div>
        </PaymentIntentCard>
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
