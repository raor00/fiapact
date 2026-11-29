"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { EASE } from "../../lib/motion/tokens";
import { Icon } from "../ui/icons";
import styles from "./landing.module.css";

export type CustodyStop = {
  stage: string;
  move: string;
  amount: string | null;
  detail: string;
  accent: string;
  custody?: boolean;
};

export const HERO_CUSTODY_STOPS: CustodyStop[] = [
  {
    stage: "Fondeado",
    move: "fondeador → custodia",
    amount: "US$80,00",
    detail: "El fondeador deposita el monto exacto",
    accent: "#9945FF",
  },
  {
    stage: "En custodia",
    move: "custodia → pedido PDA",
    amount: "US$80,00",
    detail: "Bloqueado en el programa hasta confirmar entrega",
    accent: "#19C3D6",
    custody: true,
  },
  {
    stage: "Enviado",
    move: "despacho verificado",
    amount: "En ruta",
    detail: "El proveedor despacha protegido por la custodia",
    accent: "#3B82F6",
  },
  {
    stage: "Liberado",
    move: "custodia → proveedor",
    amount: "US$80,00",
    detail: "Pago automático al confirmar la mercancía",
    accent: "#14F195",
  },
  {
    stage: "Cobros",
    move: "ventas → devolución",
    amount: "US$33,60",
    detail: "Cada venta abona el porcentaje acordado",
    accent: "#14F195",
  },
];

const ADVANCE_MS = 2800;

export function HeroCustodyRail({ caption }: { caption: string }) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(1);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const frame = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const animate = mounted && reduced === false && DYNAMIC_ENABLED && inView && !paused;

  useEffect(() => {
    if (!mounted) return;
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.15 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted]);

  useEffect(() => {
    if (!animate) return;
    const id = window.setInterval(() => {
      setActive((current) => (current + 1) % HERO_CUSTODY_STOPS.length);
    }, ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [animate]);

  const highlighted = active % HERO_CUSTODY_STOPS.length;
  const activeStop = HERO_CUSTODY_STOPS[highlighted];
  const progressPct = ((highlighted + 1) / HERO_CUSTODY_STOPS.length) * 100;

  return (
    <div
      className={styles.railPanel}
      ref={frame}
      role="group"
      aria-label="Rastro del dinero en custodia"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className={styles.railHead}>
        <p className={styles.railHeadTitle}>Trazado en vivo</p>
        <span
          className={styles.railHeadState}
          style={{
            borderColor: `${activeStop.accent}66`,
            background: `${activeStop.accent}1f`,
            color: activeStop.accent === "#9945FF" ? "#d8b4fe" : activeStop.accent,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: activeStop.accent,
              boxShadow: `0 0 10px ${activeStop.accent}`,
            }}
            aria-hidden="true"
          />
          {activeStop.stage}
        </span>
      </div>

      {/* Luminous horizontal progress rail */}
      <div className={styles.railTopBar} aria-hidden="true">
        <motion.div
          className={styles.railTopFill}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.45, ease: [...EASE] }}
        />
      </div>

      <ol className={styles.stops}>
        {HERO_CUSTODY_STOPS.map((stop, index) => {
          const isActive = index === highlighted;
          const isDone = index < highlighted;
          return (
            <li
              key={stop.stage}
              className={styles.stop}
              data-active={isActive ? "true" : "false"}
              data-done={isDone ? "true" : "false"}
              data-custody={stop.custody ? "true" : "false"}
            >
              {isActive ? (
                <motion.span
                  layoutId="hero-rail-glow"
                  className={styles.stopActiveBg}
                  style={{
                    borderColor: `${stop.accent}88`,
                    background: `linear-gradient(135deg, ${stop.accent}22 0%, rgba(255,255,255,0.04) 100%)`,
                  }}
                  transition={{ type: "spring", stiffness: 320, damping: 28 }}
                />
              ) : null}

              <button
                type="button"
                className={styles.stopButton}
                onClick={() => setActive(index)}
                aria-pressed={isActive}
                aria-label={`${stop.stage}: ${stop.detail}`}
              >
                <span
                  className={styles.stopIndex}
                  style={
                    isActive
                      ? {
                          background: stop.accent,
                          color: stop.accent === "#14F195" ? "#0e0e10" : "#ffffff",
                          boxShadow: `0 0 16px ${stop.accent}80`,
                        }
                      : isDone
                        ? {
                            background: "rgba(20, 241, 149, 0.16)",
                            color: "#14F195",
                          }
                        : undefined
                  }
                  aria-hidden="true"
                >
                  {isDone ? "✓" : String(index + 1).padStart(2, "0")}
                </span>

                <span className={styles.stopBody}>
                  <span className={styles.stopStage}>
                    {stop.custody ? <Icon name="lock" size={14} weight="bold" /> : null}
                    {stop.stage}
                  </span>
                  <span className={styles.stopMove}>{stop.move}</span>
                  <span className={styles.stopDetail}>{stop.detail}</span>
                </span>

                <span
                  className={styles.stopAmount}
                  style={
                    isActive
                      ? { color: stop.accent === "#9945FF" ? "#e9d5ff" : stop.accent }
                      : undefined
                  }
                >
                  {stop.amount ?? "—"}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className={styles.railCaption}>{caption}</p>
    </div>
  );
}
