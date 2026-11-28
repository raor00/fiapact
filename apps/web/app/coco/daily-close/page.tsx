/**
 * /coco/daily-close — the close case of the harness (spec 008 §6.2 #3).
 *
 * What the merchant owes today, in one number, and one simulated action that maps
 * to the Solana `daily_close` she already knows. The screen never says money
 * moved, never shows a raw identifier, and never pretends the payout rail is on.
 */

import { PilotBadge } from "../../../components/coco/chrome";
import { BridgeNotice } from "../../../components/coco/bridge-notice";
import styles from "../../../components/coco/coco.module.css";
import { DAILY_CLOSE_CTA, borrowerCloseActivityNote } from "../../../components/coco/copy";
import { CocoRailPanel } from "../../../components/coco/rail-panel";
import { SimulatedAction } from "../../../components/coco/simulated-action";
import { formatUsdAmount } from "../../../components/coco/view-model";
import type { CocoIntentPreview } from "../../../components/coco/view-model";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatBusinessDate, formatUsdc } from "../../../lib/chain/format";
import { makeOpaqueReference } from "../../../lib/rails/coco/intents";

export const metadata = {
  title: "Cierre del día",
};

export default async function DailyClosePage() {
  const adapter = getChainAdapter();
  const [close, profile] = await Promise.all([adapter.getDailyClose(), adapter.getBorrowerProfile()]);

  const closed = close.state === "Closed";
  const preview: CocoIntentPreview = {
    intentId: "daily-close-preview",
    kind: "borrower_daily_close",
    state: closed ? "simulated_reconciled" : "quoted",
    simulated: true,
    amountUsdBaseUnits: close.pendingSplitBaseUnits,
    indicativeBsMinorUnits: null,
    fxQuoteSource: "unavailable",
    opaqueReference: makeOpaqueReference(`CIERRE-${close.businessDate}`),
    solanaEntityRef: close.pactRef,
    caracasDate: close.businessDate,
    beneficiary: null,
    activityNote: borrowerCloseActivityNote(close.businessDate),
  };

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Cierre del día</h1>
        <p className={styles.subtitle}>
          Lo que el comercio cobró hoy y lo que toca entregar al programa. Cierre simulado del
          piloto.
        </p>
      </div>

      <BridgeNotice />

      <section className={styles.card} aria-labelledby="resumen-dia">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="resumen-dia">
            Resumen de {formatBusinessDate(close.businessDate)}
          </h2>
          <PilotBadge>{closed ? "Cerrado" : close.overdue ? "Vencido" : "Por cerrar"}</PilotBadge>
        </div>
        <dl className={styles.rows}>
          <div className={styles.row}>
            <dt>Ventas que declaraste</dt>
            <dd>{formatUsdc(close.declaredCashBaseUnits)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Pendiente de entregar</dt>
            <dd>{formatUsdc(close.pendingSplitBaseUnits)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Pact</dt>
            <dd>Pact #{close.pactRef}</dd>
          </div>
        </dl>
        <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
          {closed
            ? "El día ya está cerrado en la demostración. No queda nada por entregar de esta fecha."
            : close.onTime
              ? "Si cierras hoy, el pago vuelve al programa a tiempo y tu línea sigue igual."
              : "Si no cierras hoy, el oficial revisa tu línea. Puedes cerrar igual desde aquí."}
        </p>
      </section>

      <CocoRailPanel
        intent={preview}
        title="Cerrar el día"
        action={
          <SimulatedAction
            cta={DAILY_CLOSE_CTA}
            receiptTitle="Cierre simulado"
            rows={[
              { label: "Día", value: formatBusinessDate(close.businessDate) },
              { label: "Monto", value: formatUsdAmount(close.pendingSplitBaseUnits) },
              { label: "Referencia", value: preview.opaqueReference },
              { label: "Comercio", value: profile.businessLabel },
            ]}
            activityNote={preview.activityNote}
            activityLabel="Aviso que verías en tu cuenta de Coco"
            blockedReason={
              closed
                ? "Este día ya está cerrado en la demostración; no hace falta cerrarlo otra vez."
                : undefined
            }
            testDataNote="En el piloto no se cobra nada: el cierre real se activa solo con autorización del equipo, dentro de Fiapact."
          />
        }
      >
        <p className={styles.noteText}>
          El saldo del comercio y sus ventas en bolívares se muestran juntos aquí, sin que tenga que
          tocar nada técnico. Las cifras de esta pantalla son de prueba.
        </p>
      </CocoRailPanel>
    </div>
  );
}
