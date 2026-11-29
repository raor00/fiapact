"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import styles from "./how-it-works.module.css";

type Stage = {
  id: string;
  num: string;
  title: string;
  shortDesc: string;
  badge: string;
  accent: string;
  headline: string;
  metrics: { label: string; value: string; tone?: string }[];
  footerNote: string;
};

const STAGES: Stage[] = [
  {
    id: "custody",
    num: "01",
    title: "Pedido directo en custodia",
    shortDesc: "El comercio elige mercancía verificada. El dinero entra directo a custodia PDA, nunca en efectivo.",
    badge: "create_pact + escrow_order",
    accent: "#9945FF",
    headline: "1 Pact · 1 pedido verificado · cero efectivo desviado",
    metrics: [
      { label: "Pedido bloqueado", value: "40 forros · US$80" },
      { label: "Destino fijo", value: "Distribuidora Aurora", tone: "#c4b5fd" },
      { label: "Estado en Solana", value: "En custodia PDA", tone: "#14F195" },
    ],
    footerNote: "Regla en cadena: el dinero solo puede salir hacia el proveedor o volver al fondeador.",
  },
  {
    id: "delivery",
    num: "02",
    title: "Confirmas entrega, se libera el pago",
    shortDesc: "El proveedor despacha protegido por la custodia. Cobra al instante solo cuando confirmas recepción.",
    badge: "mark_shipped → confirm_delivery",
    accent: "#19C3D6",
    headline: "Confianza verificable sin intermediarios",
    metrics: [
      { label: "Despacho", value: "Guía en cadena" },
      { label: "Confirmación", value: "1 toque del comercio", tone: "#67e8f9" },
      { label: "Liberación", value: "US$80 → Proveedor", tone: "#14F195" },
    ],
    footerNote: "Si el proveedor no despacha a tiempo, el contrato reembolsa 100% al fondeador.",
  },
  {
    id: "bolivares",
    num: "03",
    title: "Ventas en Bolívares, cierre en Caracas",
    shortDesc: "El cliente paga en Bs con Pago Móvil vía Coco, el cierre diario abona al Pact y el proveedor liquida en Bs.",
    badge: "Pago Móvil · Cierre Caracas · Bolívar Connect",
    accent: "#2563EB",
    headline: "Pensado para la realidad comercial de Venezuela",
    metrics: [
      { label: "Cliente paga", value: "Pago Móvil (Bs)", tone: "#93c5fd" },
      { label: "Cierre del día", value: "8% abono automático" },
      { label: "Proveedor cobra", value: "Bs · Bolívar Connect", tone: "#14F195" },
    ],
    footerNote: "Riel USDC en Solana Devnet + riel bolívares en sandbox/piloto dentro de la misma pantalla.",
  },
  {
    id: "levelup",
    num: "04",
    title: "Tu nivel y tope suben solos",
    shortDesc: "Cada Pact pagado a tiempo actualiza tu reputación en Solana Devnet y desbloquea topes más altos.",
    badge: "repay_split → evaluate_pact",
    accent: "#14F195",
    headline: "Nivel 1 → Nivel 2 → Nivel 3 verificable sin servidor",
    metrics: [
      { label: "Nivel 1", value: "US$100" },
      { label: "Nivel 2", value: "US$250", tone: "#67e8f9" },
      { label: "Nivel 3", value: "US$500", tone: "#14F195" },
    ],
    footerNote: "Nadie negocia ni compra el nivel: lo calcula el programa determinísticamente en Devnet.",
  },
];

const CYCLE_MS = 5200;

export function HowItWorksImmersive() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STAGES.length);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = STAGES[activeIdx];

  return (
    <section
      className={styles.wrap}
      id="como-funciona"
      aria-labelledby="how-title"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.header}>
        <div>
          <p className={styles.kicker}>Flujo en vivo · Solana Devnet</p>
          <h2 className={styles.title} id="how-title">
            Cómo funciona Fiapact
          </h2>
          <p className={styles.sub}>
            Cuatro pasos ejecutables hoy mismo en Solana Devnet: entras con Privy, fondeas en
            custodia, cobras en bolívares y subes de nivel automáticamente.
          </p>
        </div>
        <Link href="/app" className={styles.openAppBtn}>
          Abrir App y probarlo →
        </Link>
      </div>

      <div className={styles.stageGrid}>
        <div className={styles.stepsCol} role="tablist" aria-label="Pasos de Fiapact">
          {STAGES.map((stage, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`${styles.stepBtn} ${isActive ? styles.stepBtnActive : ""}`}
                onClick={() => setActiveIdx(idx)}
              >
                {isActive ? (
                  <motion.span
                    layoutId="fiapact-how-halo"
                    className={styles.stepActiveHalo}
                    style={{ borderColor: stage.accent }}
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                  />
                ) : null}

                <span
                  className={styles.stepBadge}
                  style={isActive ? { background: stage.accent, color: stage.accent === "#14F195" ? "#0e0e10" : "#ffffff" } : undefined}
                >
                  {stage.num}
                </span>

                <div>
                  <h3 className={styles.stepTitle}>{stage.title}</h3>
                  <p className={styles.stepBody}>{stage.shortDesc}</p>
                </div>

                {isActive && !paused ? (
                  <span className={styles.progressTrack} aria-hidden="true">
                    <motion.span
                      key={`${stage.id}-bar`}
                      className={styles.progressFill}
                      style={{ background: stage.accent }}
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: CYCLE_MS / 1000, ease: "linear" }}
                    />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className={styles.visualStage}>
          <motion.div
            key={`${active.id}-glow`}
            className={styles.visualGlow}
            style={{ background: `radial-gradient(circle, ${active.accent} 0%, transparent 70%)` }}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.4, scale: 1 }}
            transition={{ duration: 0.45 }}
          />

          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              className={styles.visualContent}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={styles.visualChipRow}>
                <span className={styles.visualChip} style={{ borderColor: active.accent }}>
                  Paso {active.num} de 04
                </span>
                <span className="mono" style={{ fontSize: "0.74rem", color: "#cbd5e1" }}>
                  {active.badge}
                </span>
              </div>

              <h3 className={styles.visualHeading}>{active.headline}</h3>

              <div className={styles.mockCard}>
                <div className={styles.flowRow}>
                  {active.metrics.map((m, i) => (
                    <motion.div
                      key={m.label}
                      className={styles.flowNode}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.07 }}
                    >
                      <span className={styles.flowNodeLabel}>{m.label}</span>
                      <span className={styles.flowNodeVal} style={m.tone ? { color: m.tone } : undefined}>
                        {m.value}
                      </span>
                    </motion.div>
                  ))}
                </div>
                <p style={{ margin: 0, fontSize: "0.86rem", color: "#cbd5e1", lineHeight: 1.5 }}>
                  {active.footerNote}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className={styles.visualFoot}>
            <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>
              Ejecuta estas instrucciones en vivo en Solana Devnet
            </span>
            <Link href="/app" className={styles.openAppBtn}>
              Abrir App →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
