"use client";

/**
 * Dynamic layer mounting point (spec 009 §6.2).
 *
 * The root layout gains this one wrapper; every screen stays a server component
 * and mounts nothing. With `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` the provider renders
 * its children unchanged and starts no poller: that is the pre-009 behaviour the
 * spec asks us to keep one env var away.
 */

import type { ReactNode } from "react";
import { useEffect } from "react";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { startChainPoller } from "../../lib/dynamic/live-poller";
import { ToastHost } from "./toast-host";

export function DynamicProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!DYNAMIC_ENABLED) return;
    return startChainPoller();
  }, []);

  if (!DYNAMIC_ENABLED) return <>{children}</>;

  return (
    <>
      {children}
      <ToastHost />
    </>
  );
}
