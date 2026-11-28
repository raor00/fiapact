"use client";

/**
 * Responsive role navigation with a real `aria-current="page"`.
 *
 * Below ~860px the link row collapses behind a disclosure button; the shells are
 * server components, so the open state and the current path live here. The API
 * (`links`, `label`) is unchanged because the borrower layout imports it too.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type NavLink = { href: string; label: string };

export function NavLinks({ links, label }: { links: NavLink[]; label: string }) {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);

  // A navigation always closes the mobile panel.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className="nav-toggle"
        aria-expanded={open}
        aria-controls="nav-principal"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Cerrar" : "Menú"}
      </button>
      <nav
        className="site-nav"
        id="nav-principal"
        aria-label={label}
        data-open={open ? "true" : "false"}
      >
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
    </>
  );
}
