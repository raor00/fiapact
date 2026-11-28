"use client";

/**
 * P1-P7 — one popover primitive (spec 009 §3 D8).
 *
 * Radix Popover rather than Tooltip as the default: the same disclosure has to
 * open with a finger on a cheap Android and with a keyboard on a laptop, and a
 * tooltip alone is hover-only.
 *
 * The trigger is a real button with an underline, so it is visible before
 * hydration and reachable with Tab.
 */

import * as Popover from "@radix-ui/react-popover";
import type { ReactNode } from "react";
import styles from "./dynamic.module.css";

type Props = {
  triggerLabel: string;
  title?: string;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
};

export function InfoPopover({ triggerLabel, title, children, side = "bottom" }: Props) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className={styles.triggerLink}>
          {triggerLabel}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          side={side}
          sideOffset={8}
          collisionPadding={12}
          aria-label={triggerLabel}
        >
          {title ? <p className={styles.popoverTitle}>{title}</p> : null}
          {children}
          <Popover.Arrow className={styles.popoverArrow} width={10} height={5} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
