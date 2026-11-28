/**
 * /coco — home of the Coco WebView surface (spec 008 §6.2 #1, WU-C3).
 *
 * Read order for Carmen on a phone: what she can spend today, what she owes,
 * the three things she can do here, and the one rule that never changes (the
 * money sits in program custody until she confirms delivery). Nothing technical
 * is printed; the outside-Coco notice is stated honestly instead of pretending a
 * handshake happened.
 */

import Link from "next/link";
import { PilotBadge } from "../../components/coco/chrome";
import { BridgeNotice } from "../../components/coco/bridge-notice";
import styles from "../../components/coco/coco.module.css";
import { SCREEN_ONLY_NOTICE, SUPPLIER_ONLY_NOTE } from "../../components/coco/copy";
import { getChainAdapter } from "../../lib/chain/adapter";
import { formatBusinessDate, formatUsdc } from "../../lib/chain/format";
import { CUSTODY } from "../../lib/borrower-copy";

export const metadata = {
  title: "Inicio",
};

const DESTINATIONS = [
  {
    href: "/coco/checkout",
    label: "Cobrar",
    title: "Cobrar una venta",
    note: "Cada venta abona un poquito al Pact, sin que tengas que acordarte.",
  },
  {
    href: "/coco/daily-close",
    label: "Cierre",
    title: "Cerrar el día",
    note: "Lo que cobraste en la calle se cierra desde aquí.",
  },
  {
    href: "/coco/supplier-payout",
    label: "Proveedor",
    title: "Liquidación del proveedor",
    note: "Solo cuando el pedido ya se liberó a favor de quien entregó.",
  },
] as const;

export default async function CocoHomePage() {
  const adapter = getChainAdapter();
  const [profile, dailyClose, supplier] = await Promise.all([
    adapter.getBorrowerProfile(),
    adapter.getDailyClose(),
    adapter.getSupplier(),
  ]);

  return (
    <div className={styles.stack}>
      <div>
        <h1 className={styles.title}>Hola, {profile.label}</h1>
        <p className={styles.subtitle}>
          Tu fiado, tu cobro y tu cierre en una sola pantalla. Vista previa del piloto.
        </p>
      </div>

      <BridgeNotice />

      <section className={styles.card} aria-labelledby="nivel-hoy">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="nivel-hoy">
            Tu nivel hoy
          </h2>
          <PilotBadge>Datos de prueba</PilotBadge>
        </div>
        <span className={styles.fieldLabel}>Nivel {profile.level}</span>
        <span className={styles.amount}>{formatUsdc(profile.limitBaseUnits)}</span>
        <p className={styles.noteText}>
          Tope de tu línea. Debes {formatUsdc(profile.outstandingBaseUnits)} y ya devolviste{" "}
          {formatUsdc(profile.repaidBaseUnits)}.
        </p>
        <p className={styles.noteText} style={{ marginTop: "var(--space-2)" }}>
          El dinero de cada pedido queda en {CUSTODY} que llegaron bien.
        </p>
      </section>

      <section aria-labelledby="aqui-puedes">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="aqui-puedes">
            Qué puedes hacer aquí
          </h2>
          <PilotBadge>Simulado</PilotBadge>
        </div>
        <div className={styles.tiles}>
          {DESTINATIONS.map((item) => (
            <Link key={item.href} href={item.href} className={styles.tile}>
              <span className={styles.tileLabel}>{item.label}</span>
              <span className={styles.tileTitle}>{item.title}</span>
              <span className={styles.tileNote}>{item.note}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.card} aria-labelledby="cierre-pendiente">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="cierre-pendiente">
            Cierre pendiente
          </h2>
          <PilotBadge>{dailyClose.state === "Closed" ? "Al día" : "Por cerrar"}</PilotBadge>
        </div>
        <dl className={styles.rows}>
          <div className={styles.row}>
            <dt>Día</dt>
            <dd>{formatBusinessDate(dailyClose.businessDate)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Ventas declaradas</dt>
            <dd>{formatUsdc(dailyClose.declaredCashBaseUnits)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Pendiente de entregar</dt>
            <dd>{formatUsdc(dailyClose.pendingSplitBaseUnits)}</dd>
          </div>
        </dl>
        <div className={styles.actions}>
          <Link className={`button ghost ${styles.cta}`} href="/coco/daily-close">
            Ver el cierre del día
          </Link>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="proveedor-aqui">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="proveedor-aqui">
            Proveedor del pedido
          </h2>
          <PilotBadge>{supplier.kybVerified ? "Verificado" : "Sin verificar"}</PilotBadge>
        </div>
        <p className={styles.noteText}>
          {supplier.supplierLabel} ya tiene liquidaciones liberadas en la demostración. El paso a
          bolívares se ve aquí y es simulado.
        </p>
        <p className={styles.noteText} style={{ marginTop: "var(--space-2)" }}>
          {SUPPLIER_ONLY_NOTE}
        </p>
        <div className={styles.actions}>
          <Link className={`button ghost ${styles.cta}`} href="/coco/supplier-payout">
            Ver liquidación del proveedor
          </Link>
        </div>
      </section>

      <p className={styles.empty}>
        <span className={styles.emptyTitle}>{SCREEN_ONLY_NOTICE}</span>
        Andreína (persona ficticia del piloto) aparece solo en pantalla, sin movimientos ni pagos:
        su caso requiere revisión legal antes de operar.
      </p>
    </div>
  );
}
