"use client";

/**
 * Registers `public/sw.js` — the only place the service worker is wired up.
 *
 * Two deliberate no-ops:
 *  - development: a service worker in `next dev` serves the hashed dev assets
 *    from a cache that the next edit invalidates, which produces the classic
 *    "my change did not show up" bug. Production only.
 *  - unsupported browsers (and insecure contexts, where `navigator.serviceWorker`
 *    is absent): nothing to register, so nothing is attempted.
 *
 * Registration waits for `load` so it never competes with the first paint, and a
 * failure is logged once instead of thrown: an app that cannot be cached still
 * has to work.
 */

import { useEffect } from "react";

const SW_URL = "/sw.js";

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    const register = () => {
      if (cancelled) return;
      navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch((error: unknown) => {
        console.warn("[pwa] no se pudo registrar el service worker", error);
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
