"use client";

/**
 * Smooth spring page transitions across mobile PWA borrower screens.
 * Respects `prefers-reduced-motion` and keeps layout shift at zero.
 */

import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function BorrowerPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/borrower";
  const reduced = useReducedMotion();

  if (reduced) {
    return <>{children}</>;
  }

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
