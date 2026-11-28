/**
 * /coco — index of the INTERNAL integration harness (product constraint
 * 2026-11-28).
 *
 * Not a home screen for a product: a bench. Each card below is one case the
 * embeddable components have to survive inside Fiapact, and the supplier case is
 * shown as blocked on purpose, because the public documentation only proves a
 * customer paying a merchant.
 */

import Link from "next/link";
import { PilotBadge } from "../../components/coco/chrome";
import { BridgeNotice } from "../../components/coco/bridge-notice";
import styles from "../../components/coco/coco.module.css";
import {
  HARNESS_EMBED_NOTE,
  PRODUCT_IS_FIAPACT,
  SCREEN_ONLY_NOTICE,
  SUPPLIER_ONLY_NOTE,
  UNVERIFIED_BADGE,
} from "../../components/coco/copy";
import { getChainAdapter } from "../../lib/chain/adapter";
import { formatBusinessDate, formatUsdc } from "../../lib/chain/format";
import { CUSTODY } from "../../lib/borrower-copy";
import { PILOT, PILOT_MODE } from "../../lib/honesty-labels";

export const metadata = {
  title: "Índice del harness",
};

const CASES = [
  {
    href: "/coco/checkout",
    label: "Caso 1",
    title: "Cobro al cliente",
    note: "El cliente paga la venta dentro de Fiapact. Es el caso principal del medio de pago.",
    badge: "Principal",
  },
  {
    href: "/coco/daily-close",
    label: "Caso 2",
    title: "Cierre del día",
    note: "Lo que el comercio declara y entrega al programa al cerrar la fecha de Caracas.",
    badge: PILOT,
  },
  {
    href: "/coco/supplier-payout",
    label: "Caso 3",
    title: "Liquidación del proveedor",
    note: "Bloqueado: la información pública solo cubre el cobro de un cliente a un comercio.",
    badge: UNVERIFIED_BADGE,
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
        <h1 className={styles.title}>Harness interno del medio de pago</h1>
        <p className={styles.subtitle}>{HARNESS_EMBED_NOTE}</p>
      </div>

      <BridgeNotice />

      <section aria-labelledby="casos">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="casos">
            Casos que se prueban aquí
          </h2>
          <PilotBadge>{PILOT_MODE}</PilotBadge>
        </div>
        <div className={styles.tiles}>
          {CASES.map((item) => (
            <Link key={item.href} href={item.href} className={styles.tile}>
              <span className={styles.tileLabel}>{item.label}</span>
              <span className={styles.tileTitle}>{item.title}</span>
              <span className={styles.tileNote}>{item.note}</span>
              <span className={styles.tileBadge}>
                <PilotBadge>{item.badge}</PilotBadge>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.card} aria-labelledby="datos-piloto">
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle} id="datos-piloto">
            Datos del piloto que alimentan los casos
          </h2>
          <PilotBadge>Ficticios</PilotBadge>
        </div>
        <p className={styles.noteText}>{PRODUCT_IS_FIAPACT}</p>
        <dl className={styles.rows} style={{ marginTop: "var(--space-3)" }}>
          <div className={styles.row}>
            <dt>{profile.businessLabel} (negocio ficticio)</dt>
            <dd>Nivel {profile.level}</dd>
          </div>
          <div className={styles.row}>
            <dt>Tope de la línea</dt>
            <dd>{formatUsdc(profile.limitBaseUnits)}</dd>
          </div>
          <div className={styles.row}>
            <dt>Debe / ya devolvió</dt>
            <dd>
              {formatUsdc(profile.outstandingBaseUnits)} · {formatUsdc(profile.repaidBaseUnits)}
            </dd>
          </div>
          <div className={styles.row}>
            <dt>Cierre del {formatBusinessDate(dailyClose.businessDate)}</dt>
            <dd>{formatUsdc(dailyClose.pendingSplitBaseUnits)}</dd>
          </div>
          <div className={styles.row}>
            <dt>{supplier.supplierLabel} (proveedor ficticio)</dt>
            <dd>{supplier.kybVerified ? "Verificado" : "Sin verificar"}</dd>
          </div>
        </dl>
        <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
          Cada pedido queda en {CUSTODY} que llegaron bien.
        </p>
        <p className={styles.noteText} style={{ marginTop: "var(--space-2)" }}>
          {SUPPLIER_ONLY_NOTE}
        </p>
      </section>

      <p className={styles.empty}>
        <span className={styles.emptyTitle}>{SCREEN_ONLY_NOTICE}</span>
        Andreína (persona ficticia del piloto) aparece solo en pantalla, sin movimientos ni pagos:
        su caso requiere revisión legal antes de operar.
      </p>
    </div>
  );
}
