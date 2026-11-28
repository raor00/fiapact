"use client";

/**
 * P1 — "¿Cómo funciona la custodia?" (spec 009 §3 D8, 004 §5.1 custody tooltip).
 *
 * The mandatory phrase is imported from `lib/borrower-copy.ts` and rendered
 * inside this popover; the literal is never retyped here. Two plain steps follow,
 * written for the borrower, and the third sentence is the one that actually
 * answers the fear: if nothing arrives, the money goes back.
 */

import { CUSTODY } from "../../lib/borrower-copy";
import { InfoPopover } from "./info-popover";
import styles from "./dynamic.module.css";

export function CustodyExplainer({ side = "bottom" }: { side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <InfoPopover triggerLabel="¿Cómo funciona la custodia?" side={side}>
      <p className={styles.popoverTitle}>
        El dinero queda en {CUSTODY}.
      </p>
      <ol className={styles.popoverSteps}>
        <li>El fondeador pone el monto exacto de este pedido, no una bolsa común.</li>
        <li>
          El programa lo guarda y solo lo entrega al proveedor cuando tú confirmas que llegó como lo
          pediste.
        </li>
      </ol>
      <p className={styles.popoverNote}>
        Si el pedido no se despacha a tiempo, el dinero vuelve a quien lo fondeó.
      </p>
    </InfoPopover>
  );
}
