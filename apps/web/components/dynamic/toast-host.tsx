"use client";

/**
 * D2 — event toasts (spec 009 §3 D2).
 *
 * Bottom-right on desktop, top-center below 640px (the borrower tab bar owns the
 * bottom of a phone screen). At most three, newest first, auto-dismiss 5 s (8 s
 * for amber), paused on hover, dismissed with the button or `Esc`.
 *
 * Honesty: every toast is born from a bus event, and the copy comes from the
 * borrower or the ops table by route. A pilot result always wears the `Piloto`
 * tag, and a result the program acknowledged names the cluster it was read from;
 * only ops and audit get a "Ver prueba" link.
 */

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getConfig } from "../../lib/chain/cluster";
import { ORIGIN_LABELS } from "../../lib/chain/event-labels";
import { explorerTxUrl } from "../../lib/chain/explorer";
import { dataSourceLabel, PILOT } from "../../lib/honesty-labels";
import { borrowerToast } from "../../lib/dynamic/copy-borrower";
import { opsToast } from "../../lib/dynamic/copy-ops";
import { uiEventBus } from "../../lib/dynamic/event-bus";
import { toastStore } from "../../lib/dynamic/toast-store";
import type { Toast } from "../../lib/dynamic/toast-store";
import { DURATION, EASE } from "../../lib/motion/tokens";
import styles from "./dynamic.module.css";

const SERVER_VERSION = 0;
const AUTO_DISMISS_MS = 5000;
const AUTO_DISMISS_WARN_MS = 8000;

function useToasts(): readonly Toast[] {
  const version = useSyncExternalStore(toastStore.subscribe, toastStore.getVersion, () => SERVER_VERSION);
  return useMemo(() => toastStore.list(), [version]);
}

/** Borrower surfaces get borrower copy; everything else gets the ops table. */
function isBorrowerPath(pathname: string | null): boolean {
  return (pathname ?? "").startsWith("/borrower");
}

export function ToastHost() {
  const pathname = usePathname();
  const borrower = isBorrowerPath(pathname);
  const toasts = useToasts();

  // One subscription for the whole session: the route decides the copy.
  useEffect(() => {
    return uiEventBus.subscribe((event) => {
      const line = borrower ? borrowerToast(event) : opsToast(event);
      if (!line) return;
      toastStore.push({
        id: event.id,
        message: line.message,
        tone: line.tone,
        originLabel: ORIGIN_LABELS[event.origin],
        simulated: event.source === "simulated",
        signature: borrower ? undefined : event.signature,
      });
    });
  }, [borrower]);

  // `Esc` dismisses the newest toast; the modal host owns its own Escape.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const newest = toastStore.list()[0];
      if (newest) toastStore.dismiss(newest.id);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      className={styles.toastHost}
      aria-live="polite"
      aria-label="Avisos de la demostración"
      data-audience={borrower ? "borrower" : "ops"}
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} showProof={!borrower} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, showProof }: { toast: Toast; showProof: boolean }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);

  const lifetime = toast.tone === "warn" || toast.tone === "alert" ? AUTO_DISMISS_WARN_MS : AUTO_DISMISS_MS;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => toastStore.dismiss(toast.id), lifetime);
    return () => clearTimeout(timer);
  }, [paused, lifetime, toast.id]);

  const proof = useMemo(() => {
    if (!showProof || !toast.signature) return null;
    const config = getConfig();
    return {
      url: explorerTxUrl(toast.signature, config.cluster, config.rpcUrl),
      cluster: config.cluster,
    };
  }, [showProof, toast.signature]);

  return (
    <motion.div
      className={styles.toast}
      data-tone={toast.tone}
      role="status"
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : DURATION.base, ease: [...EASE] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.toastDot} aria-hidden="true" />
      <div className={styles.toastBody}>
        <p className={styles.toastMessage}>{toast.message}</p>
        <div className={styles.toastMeta}>
          <span className={styles.toastOrigin}>{toast.originLabel}</span>
          {toast.simulated ? (
            <span className={styles.simulatedTag}>{PILOT}</span>
          ) : proof ? (
            <span className={styles.devnetTag}>
              {dataSourceLabel("live", proof.cluster)}
            </span>
          ) : null}
          {proof ? (
            <a className={styles.toastProof} href={proof.url} target="_blank" rel="noreferrer">
              Ver prueba
            </a>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        className={styles.toastClose}
        onClick={() => toastStore.dismiss(toast.id)}
        aria-label="Cerrar aviso"
      >
        ×
      </button>
    </motion.div>
  );
}
