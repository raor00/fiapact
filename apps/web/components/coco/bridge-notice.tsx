/**
 * Honest outside-the-app notice (spec 008 §8.2, §11 layer 2).
 *
 * The server render can never know whether a mobile bridge exists, and a desk
 * browser, a judge machine and CI all answer `no_bridge`. So the first paint
 * states the limit of the pilot, and only a confirmed bridge upgrades the line
 * to "dentro de la app de Coco". Both texts are approved copy: no error code, no
 * vendor vocabulary, and never a claim that money moved.
 *
 * The probe comes from the rail (`probeCocoBridge`), which is SSR-safe and never
 * listens to raw WebView messages. Nothing here calls a payout.
 */

"use client";

import { useEffect, useState } from "react";
import { detectCocoBridge } from "../../lib/rails/coco/bridge";
import type { CocoBridgeStatus } from "../../lib/rails/coco/types";
import styles from "./coco.module.css";
import { NO_BRIDGE_NOTICE, RAIL_OFF_NOTICE } from "./copy";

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
          Estás dentro de la app de Coco en modo simulado. Puedes recorrer el flujo completo sin que
          se mueva dinero real.
        </p>
      </div>
    );
  }

  return (
    <div className="notice" role="note">
      <p>{status === "disabled" ? RAIL_OFF_NOTICE : NO_BRIDGE_NOTICE}</p>
      <p className={styles.noteText}>
        El pago real solo se activa con autorización del equipo, fuera de este piloto.
      </p>
    </div>
  );
}
