"use client";

/**
 * M6 — "Subiste de nivel" (spec 009 §3 D7 M6).
 *
 * Opens once per level the borrower reaches, then stays quiet: the level is
 * recorded in `sessionStorage`, so a reload does not re-congratulate anyone.
 *
 * The figure in the sentence is the limit the adapter returned for this level —
 * never a number written here. No points, no confetti, no glow.
 */

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { formatUsdc } from "../../lib/chain/format";
import styles from "./dynamic.module.css";

type Props = {
  /** Present only when a corroborated level transition exists. */
  levelUp: { fromLevel: number; toLevel: number; limitBaseUnits: string } | null;
};

export function LevelUpDialog({ levelUp }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!levelUp || levelUp.toLevel <= levelUp.fromLevel) return;
    const key = `fiapact.levelup.${levelUp.toLevel}`;
    try {
      if (window.sessionStorage.getItem(key) === "1") return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private mode: it congratulates again; harmless.
    }
    setOpen(true);
  }, [levelUp]);

  if (!levelUp || levelUp.toLevel <= levelUp.fromLevel) return null;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.dialogOverlay} />
        <Dialog.Content className={styles.dialogContent}>
          <Dialog.Title className={styles.dialogTitle}>
            ¡Subiste a Nivel {levelUp.toLevel}!
          </Dialog.Title>
          <Dialog.Description className={styles.dialogDescription}>
            Ahora puedes pedir hasta {formatUsdc(levelUp.limitBaseUnits)} por Pact. Lo calculó el
            programa cuando devolviste a tiempo y confirmaste que la mercancía llegó bien.
          </Dialog.Description>
          <div className={styles.dialogActions}>
            <Dialog.Close asChild>
              <button type="button">Entendido</button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
