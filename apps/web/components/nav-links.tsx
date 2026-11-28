"use client";

/**
 * Navigation links with a real `aria-current="page"`.
 *
 * The shells are server components, so the current path has to be read on the
 * client. Without this, `.site-nav a[aria-current="page"]` was styled but never
 * applied (spec 006 M1).
 */

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLink = { href: string; label: string };

export function NavLinks({ links, label }: { links: NavLink[]; label: string }) {
  const pathname = usePathname() ?? "";

  return (
    <nav className="site-nav" aria-label={label}>
      {links.map((link) => {
        const active =
          link.href === "/borrower" || link.href === "/funder"
            ? pathname === link.href
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
