"use client";

/**
 * Navigation for the internal harness: four cases, one active state.
 *
 * These are bench cases, not product destinations: the product navigation lives
 * in Fiapact's own shells, and this bar exists so a tester can hop between the
 * four integration cases in one hand.
 *
 * Below 720px it is a fixed bottom bar (52px targets, safe-area aware); from
 * 720px up the same links render inline in the header. The active state comes
 * from the path, not from a screen prop, so no route can forget to mark itself.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./coco.module.css";

const LINKS = [
  { href: "/coco", label: "Índice" },
  { href: "/coco/checkout", label: "Cobro" },
  { href: "/coco/daily-close", label: "Cierre" },
  { href: "/coco/supplier-payout", label: "Proveedor" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/coco") return pathname === "/coco";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CocoNavDesktop() {
  const pathname = usePathname() ?? "/coco";
  return (
    <nav className={styles.navDesktop} aria-label="Secciones de Coco">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={styles.ctaLink}
          aria-current={isActive(pathname, link.href) ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function CocoBottomNav() {
  const pathname = usePathname() ?? "/coco";
  return (
    <nav className={styles.bottomNav} aria-label="Secciones de Coco">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={styles.bottomLink}
          aria-current={isActive(pathname, link.href) ? "page" : undefined}
        >
          <span>{link.label}</span>
        </Link>
      ))}
    </nav>
  );
}
