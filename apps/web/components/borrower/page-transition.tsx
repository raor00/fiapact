"use client";

/**
 * Smooth spring page transitions across mobile PWA borrower screens.
 * Uses `initial={false}` on first SSR paint so the obsidian hero renders at
 * full contrast immediately, then glides smoothly on every client tab switch.
 */

import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

export function BorrowerPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/borrower";
  const reduced = useReducedMotion();
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
  }, []);

  if (reduced) {
    return <>{children}</>;
  }

  return (
    <motion.div
      key={pathname}
      initial={mounted.current ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
