"use client";

/**
 * M3 — the funding sheet (spec 009 §3 D7 M3).
 *
 * Calm and numeric: who borrows, at which level, which supplier gets paid, the
 * SKU line, the amount in test currency, and one sentence about who receives the
 * money. No promise of returns, no projection, no urgency.
 *
 * On success the event bus carries `PactFunded`/`OrderEscrowed`, which is what
 * opens the dock — the sheet does not talk to the dock directly.
 */

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { ActionButton } from "../action-button";
import { TEST_CURRENCY } from "../../lib/borrower-copy";
import { formatUsdc } from "../../lib/chain/format";
import type { ActionResult } from "../../lib/chain/types";
import styles from "./dynamic.module.css";

type Props = {
  pactRef: string;
  borrowerLabel: string;
  level: number;
  supplierLabel: string;
  supplierKyb: boolean;
  sku: string;
  itemTitle: string;
  qty: number;
  unitPriceBaseUnits: string;
  amountBaseUnits: string;
  onResult?: (result: ActionResult) => void;
};

export function FundPactSheet({
  pactRef,
  borrowerLabel,
  level,
  supplierLabel,
  supplierKyb,
  sku,
  itemTitle,
  qty,
  unitPriceBaseUnits,
  amountBaseUnits,
  onResult,
}: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="accent">
          Fondear Pact por {formatUsdc(amountBaseUnits)}
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay} />
        <Dialog.Content className={styles.dialogContent}>
          <Dialog.Title className={styles.dialogTitle}>Fondear este Pact</Dialog.Title>
          <Dialog.Description className={styles.dialogDescription}>
            El monto exacto queda guardado para este pedido, en {TEST_CURRENCY}. No es dinero real.
          </Dialog.Description>

          <div className={styles.dialogBody}>
            <dl className={styles.kvList}>
              <dt>Quien pide</dt>
              <dd>
                {borrowerLabel} · nivel {level}
              </dd>
              <dt>Se paga a</dt>
              <dd>
                {supplierLabel} {supplierKyb ? <span className="pill pill-ok">KYB verificado</span> : null}
              </dd>
              <dt>Producto</dt>
              <dd>
                {sku} · {itemTitle}
              </dd>
              <dt>Línea</dt>
              <dd>
                {qty} × {formatUsdc(unitPriceBaseUnits)}
              </dd>
              <dt>Monto</dt>
              <dd>{formatUsdc(amountBaseUnits)}</dd>
            </dl>

            <p className="notice" style={{ margin: 0 }}>
              El programa paga a {supplierLabel}, no a {borrowerLabel}. Si el pedido no se despacha a
              tiempo, el dinero vuelve a ti.
            </p>

            <div className={styles.dialogActions}>
              <ActionButton
                audience="ops"
                variant="accent"
                action={{ type: "fund-and-escrow", pactRef }}
                onResult={onResult}
              >
                Fondear Pact
              </ActionButton>
              <Dialog.Close asChild>
                <button type="button" className="ghost">
                  Todavía no
                </button>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
