/**
 * Transport notice for the embedded rail panel (spec 008 §5, §8.2; product
 * constraint 2026-11-28).
 *
 * The panel runs inside Fiapact's own pages, so the interesting question is never
 * "which app am I in" but "can this build reach a real transport at all". The
 * answer today is no, and the notice says that without offering a redirect or a
 * second product surface.
 *
 * The probe comes from the rail (`probeCocoBridge`), which is SSR-safe and never
 * listens to raw WebView messages. Nothing here calls a payout.
 */

"use client";

import { useEffect, useState } from "react";
import { detectCocoBridge } from "../../lib/rails/coco/bridge";
import type { CocoBridgeStatus } from "../../lib/rails/coco/types";
import styles from "./coco.module.css";
import { IN_APP_ONLY_NOTE, PRODUCT_IS_FIAPACT, RAIL_OFF_NOTICE } from "./copy";

export function BridgeNotice() {
  // Matches the server render, so hydration never disagrees with the first paint.
  const [status, setStatus] = useState<CocoBridgeStatus>("no_bridge");

  useEffect(() => {
    let cancelled = false;
    try {
      const detected = detectCocoBridge({ mode: "simulated" });
      if (!cancelled) setStatus(detected);
    } catch {
      if (!cancelled) setStatus("no_bridge");
    }
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "available") {
    return (
      <div className="notice notice-ok" role="status">
        <p>
          Este navegador puede hablar con el medio de pago. Todo lo que sigue corre en modo piloto
          y no mueve dinero real.
        </p>
        <p className={styles.noteText}>{IN_APP_ONLY_NOTE}</p>
      </div>
    );
  }

  return (
    <div className="notice" role="note">
      <p>{status === "disabled" ? RAIL_OFF_NOTICE : PRODUCT_IS_FIAPACT}</p>
      <p className={styles.noteText}>{IN_APP_ONLY_NOTE}</p>
    </div>
  );
}
