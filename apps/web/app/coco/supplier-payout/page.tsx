/**
 * /coco/supplier-payout — the pilot's only bolívar payout leg (spec 008 §6.1, §3.1 R-3).
 *
 * Two hard boundaries are visible in the markup, not just in a policy document:
 *
 *  - Only a released order can be turned into bolívares. While the order is in
 *    program custody the action is disabled and says why in plain Spanish.
 *  - The destination is masked, KYB-bound and never editable here. No raw phone,
 *    document or entity name reaches this screen, a URL or a log.
 *
 * Nothing on this route calls a rail: the payout is simulated end to end.
 */

import { PilotBadge } from "../../../components/coco/chrome";
import { BridgeNotice } from "../../../components/coco/bridge-notice";
import styles from "../../../components/coco/coco.module.css";
import {
  SUPPLIER_PAYOUT_BLOCKED,
  SUPPLIER_PAYOUT_CTA,
  SUPPLIER_ONLY_NOTE,
  supplierActivityNote,
} from "../../../components/coco/copy";
import { BeneficiaryMissing, BeneficiarySummary } from "../../../components/coco/beneficiary-summary";
import { PaymentIntentCard } from "../../../components/coco/payment-intent-card";
import { IndicativeQuote, SimulatedAction } from "../../../components/coco/simulated-action";
import {
  FIXTURE_BENEFICIARY,
  formatBsMinor,
  formatUsdAmount,
} from "../../../components/coco/view-model";
import type { CocoIntentPreview } from "../../../components/coco/view-model";
import { getChainAdapter } from "../../../lib/chain/adapter";
import type { PactDetail, PurchaseOrderView } from "../../../lib/chain/types";
import { makeOpaqueReference } from "../../../lib/rails/coco/intents";
import {
  PILOT_FIXTURE_QUOTE,
  caracasDateFor,
  indicativeBsMinorUnits,
} from "../../../lib/rails/coco/simulated-adapter";

export const metadata = {
  title: "Liquidación del proveedor",
};

export default async function SupplierPayoutPage() {
  const adapter = getChainAdapter();
  const [pacts, supplier, nowUnix] = await Promise.all([
    adapter.listPacts(),
    adapter.getSupplier(),
    adapter.now(),
  ]);
  const details = (await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))).filter(
    (detail): detail is PactDetail => detail !== null,
  );

  const orders: PurchaseOrderView[] = details
    .map((detail) => detail.order)
    .filter((order): order is PurchaseOrderView => order !== null);
  const released = orders.find((order) => order.state === "Released") ?? null;
  const pending = orders.find((order) => order.state === "Escrowed" || order.state === "Shipped") ?? null;
  const caracasDate = caracasDateFor(nowUnix);

  const preview: CocoIntentPreview | null = released
    ? {
        intentId: "supplier-payout-preview",
        kind: "supplier_payout_bs",
        state: "quoted",
        simulated: true,
        amountUsdBaseUnits: released.totalBaseUnits,
        indicativeBsMinorUnits: indicativeBsMinorUnits(
          released.totalBaseUnits,
          PILOT_FIXTURE_QUOTE,
        ),
        fxQuoteSource: "fixture_indicative",
        opaqueReference: makeOpaqueReference(released.poRef),
        solanaEntityRef: released.poRef,
        caracasDate,
        beneficiary: FIXTURE_BENEFICIARY,
        activityNote: supplierActivityNote(makeOpaqueReference(released.poRef)),
      }
    : null;

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Liquidación del proveedor</h1>
        <p className={styles.subtitle}>
          Pasar a bolívares lo que el programa ya liberó a favor de quien entregó. Simulado en el
          piloto.
        </p>
      </div>

      <BridgeNotice />

      {preview && released ? (
        <PaymentIntentCard
          preview={preview}
          action={
            <SimulatedAction
              cta={SUPPLIER_PAYOUT_CTA}
              receiptTitle="Liquidación simulada"
              rows={[
                { label: "Monto", value: formatUsdAmount(released.totalBaseUnits) },
                { label: "Pedido", value: released.poRef },
                { label: "Referencia", value: preview.opaqueReference },
                { label: "Destino", value: FIXTURE_BENEFICIARY.phoneMasked },
                {
                  label: "Referencia en bolívares",
                  value: preview.indicativeBsMinorUnits
                    ? formatBsMinor(preview.indicativeBsMinorUnits)
                    : "Sin referencia",
                },
              ]}
              activityNote={preview.activityNote}
              activityLabel="Aviso que verías en tu cuenta de Coco"
              testDataNote="No se envió ningún bolívar: el paso real solo se activa con autorización del equipo, fuera de este piloto."
            />
          }
        >
          <div className={styles.stack}>
            <IndicativeQuote
              amount={
                preview.indicativeBsMinorUnits
                  ? formatBsMinor(preview.indicativeBsMinorUnits)
                  : "Sin referencia"
              }
            />
            {preview.beneficiary ? (
              <BeneficiarySummary beneficiary={preview.beneficiary} />
            ) : (
              <BeneficiaryMissing />
            )}
            <p className={styles.noteText}>
              {supplier.supplierLabel} · {supplier.kybVerified ? "verificado" : "sin verificar"} ·{" "}
              {released.qty} unidades del pedido {released.poRef}
            </p>
            <p className={styles.noteText}>{SUPPLIER_ONLY_NOTE}</p>
          </div>
        </PaymentIntentCard>
      ) : (
        <p className={styles.empty}>
          <span className={styles.emptyTitle}>Todavía no hay nada liberado</span>
          Cuando un pedido se libere a favor del proveedor, aquí aparece el paso a bolívares. En el
          piloto los montos son de prueba.
        </p>
      )}

      {pending ? (
        <section className={styles.card} aria-labelledby="pedido-bloqueado">
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle} id="pedido-bloqueado">
              Pedido {pending.poRef}
            </h2>
            <PilotBadge>En custodia</PilotBadge>
          </div>
          <p className={styles.blocked}>{SUPPLIER_PAYOUT_BLOCKED}</p>
          <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
            Cuando el comercio confirme la entrega, el monto se libera y el botón de arriba se
            habilita. Nada de esto mueve dinero real en el piloto.
          </p>
        </section>
      ) : null}

      {released ? (
        <p className={styles.noteText}>
          Este paso no es un retiro del fiado ni un pago en efectivo a quien pide el crédito: es la
          última pierna del pedido, desde el programa hasta el proveedor verificado.
        </p>
      ) : null}
    </div>
  );
}
