"use client";

/**
 * Hero custody rail (spec 012 §1 S1).
 *
 * One Pact moving stop by stop through program custody, because that is the
 * whole claim: the money is somewhere specific and anyone can check it.
 *
 * Motion contract:
 *  - every stop is rendered as readable text in the server HTML; the rail adds
 *    emphasis, never content;
 *  - the travelling packet and the progress rule are SVG geometry plus
 *    `transform`/`opacity` only — never a layout property;
 *  - the sequence pauses on hover, focus and click so a visitor can read each
 *    stage, and it pauses when the rail scrolls out of view (at most two animated
 *    regions are ever active);
 *  - `prefers-reduced-motion` or `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` parks the
 *    packet on the highlighted stop and leaves every stop clickable.
 *
 * Trust Blue marks the custody stop and nothing else: green stays a state
 * (`Pagado`, `Liberado`), brass stays interaction.
 */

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
  /** The custody vault itself: the only stop that wears Trust Blue. */
  custody?: boolean;
};

export const HERO_CUSTODY_STOPS: CustodyStop[] = [
  {
    stage: "Fondeado",
    move: "fondeador → custodia",
    amount: "US$80,00",
    detail: "el fondeador entrega el monto",
  },
  {
    stage: "En custodia",
    move: "custodia → pedido",
    amount: "US$80,00",
    detail: "atado a ese pedido, en una cuenta del programa",
    custody: true,
  },
  {
    stage: "Enviado",
    move: "nota de despacho",
    amount: null,
    detail: "aquí no se mueve dinero",
  },
  {
    stage: "Liberado",
    move: "custodia → proveedor",
    amount: "US$80,00",
    detail: "paga al confirmar la entrega",
  },
  {
    stage: "Cobros",
    move: "ventas → devolución",
    amount: "US$33,60",
    detail: "un porcentaje de cada venta",
  },
];

/** Vertical centre of each stop inside the 100-unit track, before measuring. */
const STOP_Y = [10, 30, 50, 70, 90];
const PACKET_HEIGHT = 5;
const ADVANCE_MS = 2800;

export function HeroCustodyRail({ caption }: { caption: string }) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(1);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const frame = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  /** Where the highlighted row actually sits, in percent of the track. */
  const [centre, setCentre] = useState(STOP_Y[1]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Only measure and animate after hydration: the first client render has to
  // match the server markup exactly.
  const animate = mounted && reduced === false && DYNAMIC_ENABLED && inView && !paused;

  // Rows have different heights because each one carries its own explanation,
  // so the packet is placed from the measured row centre instead of a fixed
  // guess. It stays correct when the copy wraps on a narrow screen.
  useEffect(() => {
    if (!mounted) return;
    const node = list.current;
    if (!node) return;

    const measure = () => {
      const rows = Array.from(node.children) as HTMLElement[];
      const row = rows[active % HERO_CUSTODY_STOPS.length];
      if (!row) return;
      const track = node.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      if (!track.height) return;
      const offset = box.top + box.height / 2 - track.top;
      setCentre((offset / track.height) * 100);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, mounted]);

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
  const packetY = centre - PACKET_HEIGHT / 2;
  const progress = Math.min(1, Math.max(0.04, centre / 100));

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
        <p className={styles.railHeadTitle}>Trazado de un Pact</p>
        <span className={styles.railHeadState}>
          {highlighted === 1 ? "En custodia del programa" : "Un tramo a la vez"}
        </span>
      </div>

      <div className={styles.railColumns}>
        <div className={styles.railGutter} aria-hidden="true">
          <svg className={styles.railSvg} viewBox="0 0 8 100" preserveAspectRatio="none">
            <line className={styles.railTrack} x1="4" y1="0" x2="4" y2="100" />
            <motion.rect
              className={styles.railProgress}
              x="3"
              y="0"
              width="2"
              height="100"
              rx="1"
              style={{ transformBox: "fill-box", transformOrigin: "50% 0%" }}
              initial={{ scaleY: progress }}
              animate={{ scaleY: progress }}
              transition={{ duration: animate ? 0.5 : 0, ease: [...EASE] }}
            />
            {animate ? (
              <motion.rect
                className={styles.railPacket}
                x="2"
                width="4"
                height={PACKET_HEIGHT}
                rx="2"
                initial={{ y: packetY }}
                animate={{ y: packetY }}
                transition={{ duration: 0.6, ease: [...EASE] }}
              />
            ) : (
              <rect
                className={styles.railPacketStatic}
                x="2"
                y={packetY}
                width="4"
                height={PACKET_HEIGHT}
                rx="2"
              />
            )}
          </svg>
        </div>

        <ol className={styles.stops} ref={list}>
          {HERO_CUSTODY_STOPS.map((stop, index) => (
            <li
              key={stop.stage}
              className={styles.stop}
              data-active={index === highlighted ? "true" : "false"}
              data-custody={stop.custody ? "true" : "false"}
            >
              <button
                type="button"
                className={styles.stopButton}
                onClick={() => setActive(index)}
                aria-pressed={index === highlighted}
                aria-label={`${stop.stage}: ${stop.detail}`}
              >
                <span className={styles.stopIndex} aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className={styles.stopBody}>
                  <span className={styles.stopStage}>
                    {stop.custody ? <Icon name="lock" size={13} weight="bold" /> : null}
                    {stop.stage}
                  </span>
                  <span className={styles.stopMove}>{stop.move}</span>
                  <span className={styles.stopDetail}>{stop.detail}</span>
                </span>
                <span className={styles.stopAmount}>{stop.amount ?? "—"}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <p className={styles.railCaption}>{caption}</p>
    </div>
  );
}
