"use client";

/**
 * Borrower navigation.
 *
 * One link list, two presentations: an inline row in the header from 861px up,
 * and a fixed six-tab bar with 48px targets below that. The active tab always
 * carries `aria-current="page"`, and the two presentations never appear at the
 * same time.
 *
 * The two presentations are two components on purpose. `.site-header` carries a
 * `backdrop-filter`, which makes it the containing block for any descendant with
 * `position: fixed`; a bottom bar mounted inside it would be pinned to the header
 * instead of the viewport. So the shell mounts `BorrowerInlineNav` inside the
 * header and `BorrowerBottomNav` outside it, and both read `BORROWER_LINKS`.
 */

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import styles from "./borrower.module.css";
import {
  BagIcon,
  CalendarCheckIcon,
  QrIcon,
  RepeatIcon,
  RouteIcon,
  UserIcon,
} from "./icons";

type BorrowerLink = {
  href: string;
  label: string;
  /** Bottom-bar label: the shortest honest word for the tab. */
  short: string;
  icon: ComponentType<{ className?: string }>;
};

export const BORROWER_LINKS: BorrowerLink[] = [
  { href: "/borrower", label: "Mi perfil", short: "Perfil", icon: UserIcon },
  { href: "/borrower/catalog", label: "Comprar para vender", short: "Catálogo", icon: BagIcon },
  { href: "/borrower/pact", label: "Mi Pact", short: "Pact", icon: RouteIcon },
  { href: "/borrower/checkout", label: "Cobrar venta", short: "Cobrar", icon: QrIcon },
  { href: "/borrower/daily-close", label: "Cierre del día", short: "Cierre", icon: CalendarCheckIcon },
  { href: "/borrower/restock", label: "Reposición", short: "Reponer", icon: RepeatIcon },
];

function isActive(pathname: string, href: string) {
  // /borrower is a prefix of every other route, so it only matches exactly.
  return href === "/borrower" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Inline row for the sticky header; hidden below 861px. */
export function BorrowerInlineNav() {
  const pathname = usePathname() ?? "";

  return (
    <nav className={styles.nav} aria-label="Secciones de tu cuenta">
      {BORROWER_LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={styles.navLink}
          aria-current={isActive(pathname, link.href) ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Fixed six-tab bar for phones; hidden from 861px up.
 *
 * Must be rendered outside `.site-header`: the header's `backdrop-filter` would
 * become the containing block of this `position: fixed` nav and pin it to the
 * header instead of the viewport bottom.
 */
export function BorrowerBottomNav() {
  const pathname = usePathname() ?? "";
  const reduced = useReducedMotion();

  return (
    <nav className={styles.bottomNav} aria-label="Secciones principales">
      {BORROWER_LINKS.map((link) => {
        const Icon = link.icon;
        const active = isActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={styles.bottomItem}
            aria-current={active ? "page" : undefined}
          >
            {active ? (
              <motion.span
                layoutId="fiapact-dock-active"
                className={styles.bottomActivePill}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 32 }
                }
                aria-hidden="true"
              />
            ) : null}
            <span className={styles.bottomItemInner}>
              <Icon />
              <span>{link.short}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
