"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useFiapactAuth } from "./fiapact-auth-provider";
import styles from "./auth.module.css";

function shortAddr(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Header Login pill for ops & landing routes: shows "Login" when signed out,
 * or live Devnet session pill (status dot + short address + test USDC balance).
 */
export function HeaderLoginButton() {
  const { authenticated, walletAddress, usdcBalance } = useFiapactAuth();

  if (authenticated && walletAddress) {
    return (
      <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
        <Link href="/app" className={styles.connectedPill} title="Abrir tu App activa en Solana Devnet">
          <span className={styles.liveDot} aria-hidden="true" />
          <span className={styles.connectedMeta}>
            App · {shortAddr(walletAddress)}
          </span>
          {usdcBalance !== null ? (
            <span className={styles.connectedBal}>${usdcBalance.toFixed(0)}</span>
          ) : null}
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
      <Link href="/app" className={styles.loginPill}>
        Abrir App
      </Link>
    </motion.div>
  );
}

/**
 * Borrower-safe header access button (zero technical jargon for copy gates).
 */
export function BorrowerLoginPill() {
  const { authenticated } = useFiapactAuth();
  return (
    <Link href="/app" className={authenticated ? styles.connectedPill : styles.loginPill}>
      {authenticated ? (
        <>
          <span className={styles.liveDot} aria-hidden="true" />
          <span>Mi cuenta</span>
        </>
      ) : (
        "Abrir App"
      )}
    </Link>
  );
}
