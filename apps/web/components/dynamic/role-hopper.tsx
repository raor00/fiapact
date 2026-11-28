"use client";

/**
 * D11 — role hopper (spec 009 §3 D11, T4).
 *
 * A presenter aid, not product: a floating pill that jumps between the five
 * screens of one take without going back to the landing.
 *
 * It is off by default and only appears with `?director=1`, which is remembered
 * for the session. It is never mounted in the borrower layout, and it is not
 * rendered at all until the URL says so, so a judge opening the app sees exactly
 * the product.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import styles from "./dynamic.module.css";

const KEY = "fiapact.director";

const STOPS = [
  { href: "/borrower/pact", label: "Carmen" },
  { href: "/funder", label: "Luis" },
  { href: "/supplier", label: "Aurora" },
  { href: "/officer", label: "Oficial" },
  { href: "/audit", label: "Auditoría" },
] as const;

export function RoleHopper() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(KEY);
    } catch {
      stored = null;
    }
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("director");
    if (requested === "1") {
      try {
        window.sessionStorage.setItem(KEY, "1");
      } catch {
        // Private mode: the flag simply does not survive navigation.
      }
      setEnabled(true);
      return;
    }
    if (requested === "0") {
      try {
        window.sessionStorage.removeItem(KEY);
      } catch {
        // Nothing to clear.
      }
      setEnabled(false);
      return;
    }
    setEnabled(stored === "1");
  }, []);

  // Kill switch (spec 009 §3 D1): no hopper at all when the layer is off.
  if (!DYNAMIC_ENABLED) return null;
  if (!enabled) return null;

  return (
    <nav className={styles.hopper} aria-label="Modo demostración: cambiar de papel">
      <span className={styles.hopperLabel}>Modo demostración</span>
      {STOPS.map((stop) => (
        <Link key={stop.href} className={styles.hopperLink} href={stop.href}>
          {stop.label}
        </Link>
      ))}
    </nav>
  );
}
