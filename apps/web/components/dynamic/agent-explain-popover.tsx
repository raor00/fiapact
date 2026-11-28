"use client";

/**
 * P2 — "¿Por qué pidió esto?" (spec 009 §3 D8).
 *
 * Every number here comes from the restock policy the page already read: sales
 * since the last order, what is left on the shelf, the reorder point, what the
 * agent would order and the daily cap. No projection, no new figure.
 */

import { CUSTODY } from "../../lib/borrower-copy";
import { formatUsdc } from "../../lib/chain/format";
import { InfoPopover } from "./info-popover";
import styles from "./dynamic.module.css";

type Props = {
  /** Units sold since the last order. */
  soldQty: number;
  /** Units on hand now. */
  leftQty: number;
  reorderPoint: number;
  /** What the agent would order today (0 when it would do nothing). */
  orderedQty: number;
  dailyCapBaseUnits: string;
  side?: "top" | "bottom" | "left" | "right";
};

export function AgentExplainPopover({
  soldQty,
  leftQty,
  reorderPoint,
  orderedQty,
  dailyCapBaseUnits,
  side = "bottom",
}: Props) {
  return (
    <InfoPopover triggerLabel="¿Por qué pidió esto?" side={side}>
      <p className={styles.popoverTitle}>El agente no adivina: mira tus ventas y tus topes.</p>
      <ol className={styles.popoverSteps}>
        <li>Vendiste {soldQty} desde el último pedido.</li>
        <li>
          Te quedan {leftQty}; el punto de reposición es {reorderPoint}.
        </li>
        <li>
          {orderedQty > 0
            ? `Pediría ${orderedQty}, dentro de tu tope diario de ${formatUsdc(dailyCapBaseUnits)}.`
            : `Hoy no pide nada: con ${leftQty} en el estante todavía no toca reponer.`}
        </li>
      </ol>
      <p className={styles.popoverNote}>
        Sale de tu reserva de ventas propias y queda en {CUSTODY} que llegue bien.
      </p>
    </InfoPopover>
  );
}
