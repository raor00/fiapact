"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { useFiapactAuth, type UserRole } from "../../components/auth/fiapact-auth-provider";
import styles from "../../components/auth/auth.module.css";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-6)}`;
}

export function LoginForm() {
  const auth = useFiapactAuth();
  const [email, setEmail] = useState("carmen@bodega.devnet");
  const [chosenRole, setChosenRole] = useState<UserRole>(auth.role);
  const [busy, setBusy] = useState(false);

  async function handleCreateEmbedded(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await auth.loginWithEmailDevnet(email, chosenRole);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <motion.section
        className={styles.liveHero}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className={styles.liveHeroInner}>
          <div className={styles.badgeRow}>
            <span className={styles.devnetBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              Solana Devnet en vivo
            </span>
            <span className={styles.privyBadge}>
              {auth.privyConfigured
                ? "Privy Cloud activo · Embedded Solana Wallet"
                : "Privy SDK integrado · Devnet Wallet instantánea"}
            </span>
          </div>

          <h2 className={styles.heroTitle}>
            {auth.authenticated
              ? "Sesión activa en Solana Devnet"
              : "Login sin frases semilla con Privy"}
          </h2>

          <p className={styles.heroSub}>
            {auth.authenticated
              ? "Tu cuenta ya tiene dirección real en Solana Devnet. Fondea SOL y USDC de prueba en un clic y ejecuta transacciones reales del contrato."
              : "Inicia sesión con correo o wallet. Se crea tu cuenta embebida en Solana Devnet lista para firmar y probar cada paso del contrato en vivo."}
          </p>

          {auth.authenticated && auth.walletAddress ? (
            <>
              <div className={styles.statsGrid}>
                <div className={styles.statTile}>
                  <span className={styles.statLabel}>Cuenta conectada</span>
                  <span className={styles.statVal}>{shortAddr(auth.walletAddress)}</span>
                  <div style={{ marginTop: 6 }}>
                    <a
                      href={`https://explorer.solana.com/address/${auth.walletAddress}?cluster=devnet`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "#19c3d6", fontSize: "0.78rem", fontWeight: 600 }}
                    >
                      Ver en Solana Explorer ↗
                    </a>
                  </div>
                </div>
                <div className={styles.statTile}>
                  <span className={styles.statLabel}>Saldo SOL (Devnet)</span>
                  <span className={`${styles.statVal} ${styles.statValCyan}`}>
                    {auth.balanceLoading && auth.solBalance === null
                      ? "Leyendo…"
                      : `${(auth.solBalance ?? 0).toFixed(4)} SOL`}
                  </span>
                </div>
                <div className={styles.statTile}>
                  <span className={styles.statLabel}>USDC de prueba (Devnet)</span>
                  <span className={`${styles.statVal} ${styles.statValMint}`}>
                    {auth.balanceLoading && auth.usdcBalance === null
                      ? "Leyendo…"
                      : `US$${(auth.usdcBalance ?? 0).toFixed(2)}`}
                  </span>
                </div>
              </div>

              <div className="row" style={{ gap: 10 }}>
                <button
                  type="button"
                  className={styles.mintBtn}
                  disabled={auth.faucetBusy}
                  onClick={() => void auth.requestDevnetFaucet(chosenRole)}
                >
                  {auth.faucetBusy
                    ? "Ejecutando en Devnet…"
                    : "Fondear 0.04 SOL + 500 USDC y registrar en Devnet"}
                </button>
                <Link href="/live" className={styles.primaryBtn}>
                  Probar contrato en vivo →
                </Link>
                <Link href="/borrower" className={styles.secondaryBtn}>
                  Ir a App PWA
                </Link>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => void auth.logout()}
                >
                  Cerrar sesión
                </button>
              </div>
            </>
          ) : null}
        </div>
      </motion.section>

      {auth.error ? (
        <p className="notice notice-alert" role="alert">
          {auth.error}
        </p>
      ) : null}

      {auth.lastFaucetSigs.length > 0 ? (
        <motion.section
          className="card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="card-head">
            <h3>Transacciones confirmadas en Solana Devnet</h3>
            <span className="pill pill-ok">Devnet</span>
          </div>
          <div className="stack">
            {auth.lastFaucetSigs.map((item) => (
              <div key={item.signature} className={styles.stepTxRow}>
                <strong>{item.label}</strong>
                <a
                  href={item.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.txChip}
                >
                  {item.signature.slice(0, 10)}…{item.signature.slice(-8)} · Explorer ↗
                </a>
              </div>
            ))}
          </div>
        </motion.section>
      ) : null}

      {!auth.authenticated ? (
        <div className="grid grid-2">
          <form className="card stack" onSubmit={handleCreateEmbedded} aria-labelledby="login-privy">
            <div className="card-head">
              <h2 id="login-privy">Entrar con correo (Wallet embebida Devnet)</h2>
              <span className="pill pill-ok">Privy + Solana</span>
            </div>

            <div className="field">
              <label className="label" htmlFor="role-select">
                Rol para probar
              </label>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className={chosenRole === "borrower" ? styles.primaryBtn : styles.secondaryBtn}
                  onClick={() => setChosenRole("borrower")}
                >
                  Comercio (Pedir mercancía)
                </button>
                <button
                  type="button"
                  className={chosenRole === "funder" ? styles.primaryBtn : styles.secondaryBtn}
                  onClick={() => setChosenRole("funder")}
                >
                  Fondeador (Fondear Pacts)
                </button>
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="email">
                Tu correo
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="row" style={{ gap: 10 }}>
              {auth.privyConfigured ? (
                <button type="button" className={styles.primaryBtn} onClick={auth.loginWithPrivy}>
                  Login con Privy (Correo / Google)
                </button>
              ) : null}
              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                {busy
                  ? "Creando cuenta Devnet…"
                  : auth.privyConfigured
                    ? "O crear wallet Devnet instantánea"
                    : "Login y crear cuenta Solana Devnet"}
              </button>
            </div>
          </form>

          <section className="card stack" aria-labelledby="login-wallet">
            <div className="card-head">
              <h2 id="login-wallet">Conectar wallet Solana externa</h2>
              <span className="pill">Devnet</span>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Si ya tienes <strong>Phantom</strong> o <strong>Backpack</strong> en red{" "}
              <strong>Solana Devnet</strong>, conéctala directo. Luego puedes pedir 0.04 SOL y 500
              USDC de prueba con un clic.
            </p>
            <div>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => void auth.connectBrowserWallet(chosenRole)}
              >
                Conectar Phantom / Backpack (Devnet)
              </button>
            </div>
            <p className="tiny muted" style={{ margin: 0 }}>
              Solo red <strong>Solana Devnet</strong> y dólares digitales de prueba. Nunca dinero
              real ni mainnet.
            </p>
          </section>
        </div>
      ) : null}
    </div>
  );
}
