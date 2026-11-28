"use client";

/**
 * Borrower navigation.
 *
 * One link list, two presentations: an inline row in the header from 861px up,
 * and a fixed six-tab bar with 48px targets below that. The active tab always
 * carries `aria-current="page"`, and the two presentations never appear at the
 * same time.
 */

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

export function BorrowerNav() {
  const pathname = usePathname() ?? "";

  return (
    <>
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

      <nav className={styles.bottomNav} aria-label="Secciones principales">
        {BORROWER_LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={styles.bottomItem}
              aria-current={isActive(pathname, link.href) ? "page" : undefined}
            >
              <Icon />
              <span>{link.short}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
