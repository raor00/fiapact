"use client";

/**
 * A two-step confirmation for an irreversible action (spec 009 §3 D7 M4, M5).
 *
 * The trigger opens a modal that states the consequence before it offers the real
 * submit. Radix owns the focus trap, `Esc` and returning focus to the trigger; this
 * file owns the copy and the honesty: the submit is the shared `ActionButton`, so a
 * simulated result reads `Simulado` and a rejected one reads `Rechazado`.
 *
 * The dialog stays open after the answer on purpose. Closing it automatically would
 * hide the only line that says nothing was written.
 */

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { useState } from "react";
import { ActionButton } from "../action-button";
import type { ActionResult, ChainAction } from "../../lib/chain/types";
import styles from "./dynamic.module.css";

type Props = {
  action: ChainAction;
  /** Trigger label. Kept identical to the shipped control where 004 names it. */
  label: string;
  title: string;
  consequence: ReactNode;
  /** Line rendered immediately above the submit (a guardrail, not a decoration). */
  confirmLine?: ReactNode;
  reviewLabel?: string;
  audience?: "ops" | "borrower";
  variant?: "primary" | "ghost" | "danger" | "accent";
  disabled?: boolean;
  disabledReason?: string;
  onResult?: (result: ActionResult) => void;
};

export function ConfirmActionDialog({
  action,
  label,
  title,
  consequence,
  confirmLine,
  reviewLabel,
  audience = "ops",
  variant = "primary",
  disabled = false,
  disabledReason,
  onResult,
}: Props) {
  const [open, setOpen] = useState(false);

  const triggerClass =
    variant === "ghost"
      ? "ghost"
      : variant === "danger"
        ? "danger"
        : variant === "accent"
          ? "accent"
          : undefined;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={triggerClass}
          disabled={disabled}
          aria-disabled={disabled}
          title={disabled ? disabledReason : undefined}
        >
          {label}
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay} />
        <Dialog.Content className={styles.dialogContent}>
          <Dialog.Title className={styles.dialogTitle}>{title}</Dialog.Title>
          <Dialog.Description className={styles.dialogDescription}>
            Nada se aplica hasta que confirmes. Puedes cerrar esta ventana sin cambiar nada.
          </Dialog.Description>

          <div className={styles.dialogBody}>
            <p style={{ margin: 0 }}>{consequence}</p>
            {confirmLine ? <p className={styles.guardrail}>{confirmLine}</p> : null}

            <div className={styles.dialogActions}>
              <ActionButton
                audience={audience}
                variant={variant}
                action={action}
                disabled={disabled}
                disabledReason={disabledReason}
                onResult={onResult}
              >
                {reviewLabel ?? label}
              </ActionButton>
              <Dialog.Close asChild>
                <button type="button" className="ghost">
                  Cerrar
                </button>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
