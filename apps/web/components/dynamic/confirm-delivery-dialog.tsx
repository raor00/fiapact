"use client";

/**
 * M1 — "Confirmar entrega" (spec 009 §3 D7, 004 §5.1).
 *
 * The inline confirmation card becomes a trigger for this dialog. Two rules are
 * not negotiable:
 *  1. `CONFIRM_GUARDRAIL` renders immediately above the release button. The
 *     string is imported from `lib/borrower-copy.ts`; the literal is never
 *     retyped, so `check:copy` keeps proving it.
 *  2. Nothing here claims a write. The button is the same honest `ActionButton`
 *     used elsewhere: in fixture mode it answers `Simulado`, and the toast that
 *     the event bus fires carries the same tag.
 */

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { ActionButton } from "../action-button";
import { CONFIRM_GUARDRAIL, CUSTODY } from "../../lib/borrower-copy";
import { formatUsdc } from "../../lib/chain/format";
import styles from "./dynamic.module.css";

type Props = {
  pactRef: string;
  qty: number;
  itemNoun: string;
  supplierLabel: string;
  amountBaseUnits: string;
  /** False while the order is not shippable (draft, released, disputed). */
  canConfirm: boolean;
  disabledReason?: string;
};

export function ConfirmDeliveryDialog({
  pactRef,
  qty,
  itemNoun,
  supplierLabel,
  amountBaseUnits,
  canConfirm,
  disabledReason,
}: Props) {
  const [open, setOpen] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setReviewed(false);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          disabled={!canConfirm}
          aria-disabled={!canConfirm}
          title={!canConfirm ? disabledReason : undefined}
        >
          Llegó bien, es lo que pedí
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay} />
        <Dialog.Content className={styles.dialogContent}>
          <Dialog.Title className={styles.dialogTitle}>¿Llegó tu pedido?</Dialog.Title>
          <Dialog.Description className={styles.dialogDescription}>
            Revisa la mercancía antes de confirmar. Hasta que confirmes, el dinero sigue en{" "}
            {CUSTODY}.
          </Dialog.Description>

          <div className={styles.dialogBody}>
            <dl className={styles.kvList}>
              <dt>Pedido</dt>
              <dd>
                {qty} {itemNoun}
              </dd>
              <dt>Proveedor</dt>
              <dd>{supplierLabel}</dd>
              <dt>Monto guardado</dt>
              <dd>{formatUsdc(amountBaseUnits)}</dd>
            </dl>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
              />
              <span>Sí, revisé la mercancía y está como la pedí.</span>
            </label>

            <p className={styles.guardrail}>
              <strong>{CONFIRM_GUARDRAIL}</strong> Al confirmar, el dinero guardado se le paga al
              proveedor y no se puede deshacer desde esta pantalla.
            </p>

            <div className={styles.dialogActions}>
              <ActionButton
                audience="borrower"
                action={{ type: "confirm-delivery", pactRef }}
                disabled={!reviewed || !canConfirm}
                disabledReason={
                  canConfirm
                    ? "Marca la casilla después de revisar la mercancía."
                    : disabledReason
                }
              >
                Llegó bien, es lo que pedí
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
