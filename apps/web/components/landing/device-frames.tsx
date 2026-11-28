/**
 * Flat CSS device frames for the showcase (spec 012 §3.3).
 *
 * No PNG bezels, no SVG phone illustrations, no shadow: a hairline border, a
 * radius and a speaker notch. The screen keeps a fixed `aspect-ratio`, so the
 * frame reserves its exact box before the image decodes and the landing has zero
 * layout shift even when a capture file is missing.
 *
 * Server-safe: no hooks, no client boundary.
 */

import type { ReactNode } from "react";
import styles from "./landing.module.css";

/** Phone bezel, 390 × 844 (Carmen's screen). */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <span className={styles.phoneFrame}>
      <span className={styles.phoneNotch} aria-hidden="true" />
      <span className={styles.phoneScreen}>{children}</span>
    </span>
  );
}

/** Desktop browser frame, 1440 × 900 (operations, profile and audit). */
export function DesktopFrame({
  children,
  route,
  badge,
}: {
  children: ReactNode;
  route: string;
  badge: string;
}) {
  return (
    <span className={styles.desktopFrame}>
      <span className={styles.desktopChrome} aria-hidden="true">
        <span className={styles.desktopDots}>
          <span />
          <span />
          <span />
        </span>
        <span className={styles.desktopRoute}>{route}</span>
        <span className={styles.desktopBadge}>{badge}</span>
      </span>
      <span className={styles.desktopScreen}>{children}</span>
    </span>
  );
}
