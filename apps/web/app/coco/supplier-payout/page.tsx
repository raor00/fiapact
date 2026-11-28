/**
 * /coco/supplier-payout — the BLOCKED case, shown as blocked (product constraint
 * 2026-11-28; spec 008 §3.1 R-3).
 *
 * What the public documentation proves is a customer paying a merchant. It proves
 * nothing about a platform paying a business, so this leg is refused with the
 * named code `BLOCKED_UNVERIFIED_FLOW` and parked in `blocked_unverified` instead
 * of being promised with a disabled button and a hopeful note.
 *
 * The order facts stay on screen because they are what the rail *would* need: the
 * released order, the amount, the masked destination. The action does not exist.
 */

import { PilotBadge } from "../../../components/coco/chrome";
import { BridgeNotice } from "../../../components/coco/bridge-notice";
import styles from "../../../components/coco/coco.module.css";
import {
  SUPPLIER_ONLY_NOTE,
  SUPPLIER_PAYOUT_BLOCKED,
  SUPPLIER_PAYOUT_UNVERIFIED,
  UNVERIFIED_BADGE,
} from "../../../components/coco/copy";
import { BeneficiarySummary } from "../../../components/coco/beneficiary-summary";
import { CocoRailPanel } from "../../../components/coco/rail-panel";
import { formatUsdAmount } from "../../../components/coco/view-model";
import type { CocoIntentPreview } from "../../../components/coco/view-model";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatBusinessDate } from "../../../lib/chain/format";
import type { PactDetail, PurchaseOrderView } from "../../../lib/chain/types";
import { makeOpaqueReference } from "../../../lib/rails/coco/intents";
import { FIXTURE_BENEFICIARY } from "../../../components/coco/view-model";
import { caracasDateFor } from "../../../lib/rails/coco/simulated-adapter";

export const metadata = {
  title: "Liquidación del proveedor (bloqueada)",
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
  const pending =
    orders.find((order) => order.state === "Escrowed" || order.state === "Shipped") ?? null;
  const caracasDate = caracasDateFor(nowUnix);

  // No quote and no state past `blocked_unverified`: refused, never quoted.
  const preview: CocoIntentPreview | null = released
    ? {
        intentId: "supplier-payout-preview",
        kind: "supplier_payout_bs",
        state: "blocked_unverified",
        simulated: true,
        amountUsdBaseUnits: released.totalBaseUnits,
        indicativeBsMinorUnits: null,
        fxQuoteSource: "unavailable",
        opaqueReference: makeOpaqueReference(released.poRef),
        solanaEntityRef: released.poRef,
        caracasDate,
        beneficiary: FIXTURE_BENEFICIARY,
        activityNote: "",
      }
    : null;

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Liquidación del proveedor</h1>
        <p className={styles.subtitle}>
          Caso bloqueado del harness. Se muestra para que la negativa quede visible y no se
          convierta en una promesa.
        </p>
      </div>

      <BridgeNotice />

      <section className={styles.card} aria-labelledby="no-verificado">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="no-verificado">
            Capacidad no verificada
          </h2>
          <span className="pill pill-warn">{UNVERIFIED_BADGE}</span>
        </div>
        <p className={styles.blocked}>{SUPPLIER_PAYOUT_UNVERIFIED}</p>
        <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
          Para habilitarlo haría falta documentación pública del medio de pago que cubra un pago de
          una plataforma a un negocio, además de la autorización del piloto. Mientras eso no exista,
          el caso queda cerrado.
        </p>
        <p className={styles.noteText} style={{ marginTop: "var(--space-2)" }}>
          {SUPPLIER_ONLY_NOTE}
        </p>
      </section>

      {preview && released ? (
        <CocoRailPanel
          intent={preview}
          title="Lo que el caso necesitaría"
          trailLink
          context={
            <p className={styles.noteText}>
              Pedido {released.poRef} · {released.qty} unidades · {supplier.supplierLabel} (
              {supplier.kybVerified ? "verificado" : "sin verificar"}) · día{" "}
              {formatBusinessDate(caracasDate)}
            </p>
          }
          beneficiary={<BeneficiarySummary beneficiary={FIXTURE_BENEFICIARY} />}
          action={
            <div className={styles.actions}>
              <button type="button" className={`button ${styles.cta}`} disabled>
                Pasar liquidación a bolívares (no disponible)
              </button>
              <p className={styles.blocked}>{SUPPLIER_PAYOUT_UNVERIFIED}</p>
            </div>
          }
        >
          <p className={styles.noteText}>
            Monto liberado a favor del proveedor en la demostración:{" "}
            {formatUsdAmount(released.totalBaseUnits)}. No hay referencia en bolívares porque no hay
            cotización para una capacidad no verificada.
          </p>
        </CocoRailPanel>
      ) : (
        <p className={styles.empty}>
          <span className={styles.emptyTitle}>Todavía no hay nada liberado</span>
          Cuando un pedido se libere a favor del proveedor, sus datos aparecen aquí. La capacidad de
          pago sigue sin verificar en cualquier caso.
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
            Cuando el comercio confirme la entrega, el monto se libera en el programa. Nada de esto
            habilita un pago a bolívares: esa capacidad es la que falta verificar.
          </p>
        </section>
      ) : null}
    </div>
  );
}
