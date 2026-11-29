"use client";

import { useRef } from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import { FiapactLogo } from "../brand/fiapact-logo";
import styles from "./auth.module.css";

type Props = {
  holder: string;
  address: string | null;
  usdcBalance: number | null;
  solBalance: number | null;
  level: number;
  creditLimitUsd: number;
  providerLabel: string;
};

function maskedCardAddr(addr: string | null) {
  if (!addr) return "DEVNET •••• •••• FIAP";
  return `${addr.slice(0, 4)}  ••••  ••••  ${addr.slice(-4)}`;
}

export function FiapactCard3D({
  holder,
  address,
  usdcBalance,
  solBalance,
  level,
  creditLimitUsd,
  providerLabel,
}: Props) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const smoothX = useSpring(mouseX, { stiffness: 220, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 220, damping: 24 });

  const rotateX = useTransform(smoothY, [0, 1], [11, -11]);
  const rotateY = useTransform(smoothX, [0, 1], [-13, 13]);

  const glareX = useTransform(smoothX, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(smoothY, [0, 1], ["0%", "100%"]);

  const sheenBg = useMotionTemplate`radial-gradient(circle 280px at ${glareX} ${glareY}, rgba(20, 241, 149, 0.24), rgba(153, 69, 255, 0.18) 42%, transparent 75%)`;
  const borderGlow = useMotionTemplate`radial-gradient(circle 240px at ${glareX} ${glareY}, rgba(25, 195, 214, 0.55), rgba(153, 69, 255, 0.25) 55%, rgba(255, 255, 255, 0.12) 100%)`;

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    mouseX.set(x);
    mouseY.set(y);
  }

  function handlePointerLeave() {
    mouseX.set(0.5);
    mouseY.set(0.5);
  }

  return (
    <div className={styles.card3dPerspective}>
      <motion.div
        ref={cardRef}
        className={styles.card3dOuter}
        style={{ rotateX, rotateY, background: borderGlow }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        whileHover={{ scale: 1.015 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <div className={styles.card3dInner}>
          {/* Cursor-following holographic glare */}
          <motion.div
            className={styles.card3dGlare}
            style={{ background: sheenBg }}
            aria-hidden="true"
          />

          {/* Ambient static Solana aura */}
          <div className={styles.card3dAura} aria-hidden="true" />

          {/* Top row: Brand + metallic chip + level pill */}
          <div className={styles.card3dTop}>
            <FiapactLogo size={30} inverted animated />
            <div className={styles.card3dTopRight}>
              <span className={styles.card3dChip} aria-hidden="true" />
              <span className={styles.card3dLevel}>
                <span className={styles.liveDot} aria-hidden="true" />
                Nivel {level}
              </span>
            </div>
          </div>

          {/* Center balance */}
          <div className={styles.card3dBalanceBlock}>
            <span className={styles.card3dLabel}>Saldo disponible (USDC Devnet)</span>
            <div className={styles.card3dAmount}>
              {usdcBalance !== null ? `US$${usdcBalance.toFixed(2)}` : "US$0.00"}
            </div>
            <div className={styles.card3dSubRow}>
              <span>
                Tope mercancía: <strong>US${creditLimitUsd.toFixed(2)}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Gas: <strong>{solBalance !== null ? `${solBalance.toFixed(4)} SOL` : "0 SOL"}</strong>
              </span>
            </div>
          </div>

          {/* Bottom row: holder + masked wallet + explorer */}
          <div className={styles.card3dFoot}>
            <div>
              <span className={styles.card3dFootLabel}>{providerLabel}</span>
              <div className={styles.card3dAddr}>{maskedCardAddr(address)}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <span className={styles.card3dFootLabel}>{holder}</span>
              {address ? (
                <a
                  href={`https://explorer.solana.com/address/${address}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.card3dLink}
                >
                  Explorer ↗
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
