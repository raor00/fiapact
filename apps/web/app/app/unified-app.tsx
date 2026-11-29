"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useFiapactAuth, type UserRole } from "../../components/auth/fiapact-auth-provider";
import { FiapactCard3D } from "../../components/auth/fiapact-card-3d";
import { LiveDevnetRunner, type DevnetSnapshot } from "../live/live-runner";
import styles from "../../components/auth/auth.module.css";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-6)}`;
}

type AppSection = "resumen" | "credito" | "bolivares" | "perfil" | "explorar";

const NAV_SECTIONS: { id: AppSection; label: string; short: string }[] = [
  { id: "resumen", label: "Resumen", short: "Inicio" },
  { id: "credito", label: "Crédito y Pact", short: "Crédito" },
  { id: "bolivares", label: "Bolívares (Bs)", short: "Bs" },
  { id: "perfil", label: "Mi perfil", short: "Perfil" },
  { id: "explorar", label: "Todas las vistas", short: "Más" },
];

export function UnifiedAppShell() {
  const auth = useFiapactAuth();
  const [email, setEmail] = useState("carmen@bodega.devnet");
  const [chosenRole, setChosenRole] = useState<UserRole>(auth.role);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<AppSection>("resumen");
  const [snapshot, setSnapshot] = useState<DevnetSnapshot | null>(null);
  const [bolivarBusy, setBolivarBusy] = useState(false);
  const [bolivarMsg, setBolivarMsg] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/devnet/state", { cache: "no-store" });
      if (res.ok) setSnapshot((await res.json()) as DevnetSnapshot);
    } catch {
      // Ignore transient RPC error
    }
  }, []);

  useEffect(() => {
    if (auth.authenticated) {
      void loadSnapshot();
    }
  }, [auth.authenticated, loadSnapshot]);

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await auth.loginWithEmailDevnet(email, chosenRole);
    } finally {
      setBusy(false);
    }
  }

  async function testBolivarPayout() {
    setBolivarBusy(true);
    setBolivarMsg(null);
    try {
      const res = await fetch("/api/bolivar/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: "PO-DEVNET-APP",
          amountUsdCents: 2000,
          supplierLabel: "Distribuidora Aurora",
        }),
      });
      const data = (await res.json()) as {
        status?: string;
        mode?: string;
        payoutId?: string;
        message?: string;
        error?: string;
      };
      setBolivarMsg(
        `${data.mode ?? "sandbox"} · ${data.status ?? "enviado"}${
          data.payoutId ? ` · Ref ${data.payoutId}` : ""
        } — ${data.message ?? data.error ?? "Solicitud procesada."}`,
      );
    } catch (e) {
      setBolivarMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBolivarBusy(false);
    }
  }

  return (
    <div className={styles.appWorkspace}>
      <AnimatePresence mode="wait">
        {!auth.authenticated ? (
          <motion.div
            key="gate"
            className="stack"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <section className={styles.liveHero}>
              <div className={styles.liveHeroInner}>
                <div className={styles.badgeRow}>
                  <span className={styles.devnetBadge}>
                    <span className={styles.liveDot} aria-hidden="true" />
                    Solana Devnet · En vivo
                  </span>
                  <span className={styles.privyBadge}>
                    {auth.privyConfigured
                      ? "Privy activo · Wallet embebida"
                      : "Privy integrado · Acceso instantáneo"}
                  </span>
                </div>
                <h1 className={styles.heroTitle}>Entra a tu cuenta Fiapact</h1>
                <p className={styles.heroSub}>
                  Inicia sesión con tu correo o wallet para ver tu nivel, pedir mercancía en
                  custodia, cobrar en bolívares y probar el contrato en vivo.
                </p>
              </div>
            </section>

            {auth.error ? (
              <p className="notice notice-alert" role="alert">
                {auth.error}
              </p>
            ) : null}

            <div className="grid grid-2">
              <form className="card stack" onSubmit={handleLogin} aria-labelledby="app-login-title">
                <div className="card-head">
                  <h2 id="app-login-title">Entrar con correo</h2>
                  <span className="pill pill-ok">Sin frase semilla</span>
                </div>

                <div className="field">
                  <label className="label" htmlFor="app-role">
                    ¿Cómo quieres entrar?
                  </label>
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className={chosenRole === "borrower" ? styles.primaryBtn : styles.secondaryBtn}
                      onClick={() => setChosenRole("borrower")}
                    >
                      Comercio
                    </button>
                    <button
                      type="button"
                      className={chosenRole === "funder" ? styles.primaryBtn : styles.secondaryBtn}
                      onClick={() => setChosenRole("funder")}
                    >
                      Fondeador
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label className="label" htmlFor="app-email">
                    Correo electrónico
                  </label>
                  <input
                    id="app-email"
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
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={auth.loginWithPrivy}
                    >
                      Entrar con Privy
                    </button>
                  ) : null}
                  <button type="submit" className={styles.primaryBtn} disabled={busy}>
                    {busy ? "Creando cuenta…" : "Entrar a la App"}
                  </button>
                </div>
              </form>

              <section className="card stack" aria-labelledby="app-wallet-title">
                <div className="card-head">
                  <h2 id="app-wallet-title">Conectar wallet Solana</h2>
                  <span className="pill">Devnet</span>
                </div>
                <p className="muted" style={{ margin: 0 }}>
                  Conecta <strong>Phantom</strong> o <strong>Backpack</strong> en red{" "}
                  <strong>Solana Devnet</strong>. Al entrar podrás recargar saldo de prueba en un
                  clic.
                </p>
                <div>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => void auth.connectBrowserWallet(chosenRole)}
                  >
                    Conectar Phantom / Backpack
                  </button>
                </div>
              </section>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="workspace"
            className="stack"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {/* Desktop section switcher pills */}
            <nav className={styles.appSectionNav} aria-label="Secciones de la aplicación">
              {NAV_SECTIONS.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.sectionTab} ${active ? styles.sectionTabActive : ""}`}
                    onClick={() => setSection(item.id)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="app-section-pill"
                        className={styles.sectionTabBg}
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      />
                    ) : null}
                    <span className={styles.sectionTabLabel}>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <AnimatePresence mode="wait">
              {section === "resumen" ? (
                <motion.div
                  key="sec-resumen"
                  className="stack"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  {/* Interactive 3D Balance Card + Quick Actions Hub */}
                  <div className={styles.summaryGrid}>
                    <FiapactCard3D
                      holder={auth.email ?? "carmen@bodega.devnet"}
                      address={auth.walletAddress}
                      usdcBalance={auth.usdcBalance}
                      solBalance={auth.solBalance}
                      level={snapshot?.carmen?.level ?? 2}
                      creditLimitUsd={snapshot?.carmen?.limitUsd ?? 250}
                      providerLabel={auth.providerKind === "privy" ? "PRIVY · SOLANA DEVNET" : "FIAPACT · SOLANA DEVNET"}
                    />

                    <section className="card stack" style={{ justifyContent: "space-between" }}>
                      <div className="stack" style={{ gap: 10 }}>
                        <div className="card-head" style={{ marginBottom: 0 }}>
                          <h2 style={{ margin: 0 }}>Tu actividad en vivo</h2>
                          <span className="pill pill-ok">Solana Devnet</span>
                        </div>
                        <div className="grid grid-2" style={{ gap: 10 }}>
                          <div style={{ padding: "12px 14px", borderRadius: 16, background: "var(--surface-2)" }}>
                            <span className="tiny muted" style={{ display: "block" }}>Pedidos verificados</span>
                            <strong style={{ fontSize: "1.25rem" }}>{snapshot?.carmen?.poCount ?? 0} pedidos</strong>
                          </div>
                          <div style={{ padding: "12px 14px", borderRadius: 16, background: "var(--surface-2)" }}>
                            <span className="tiny muted" style={{ display: "block" }}>Entregas a tiempo</span>
                            <strong style={{ fontSize: "1.25rem", color: "var(--state-ok)" }}>
                              {snapshot?.carmen?.confirmedDeliveries ?? 0} confirmadas
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="row" style={{ gap: 10 }}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => setSection("credito")}
                        >
                          Pedir mercancía →
                        </button>
                        <button
                          type="button"
                          className={styles.mintBtn}
                          disabled={auth.faucetBusy}
                          onClick={() => void auth.requestDevnetFaucet()}
                        >
                          {auth.faucetBusy ? "Recargando…" : "+ Recargar US$500"}
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setSection("bolivares")}
                        >
                          Cobrar en Bs
                        </button>
                      </div>
                    </section>
                  </div>

                  {auth.lastFaucetSigs.length > 0 ? (
                    <section className="card">
                      <div className="card-head">
                        <h3>Recarga confirmada en Solana Devnet</h3>
                        <span className="pill pill-ok">Confirmado</span>
                      </div>
                      <div className={styles.stepTxRow}>
                        {auth.lastFaucetSigs.map((item) => (
                          <a
                            key={item.signature}
                            href={item.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.txChip}
                          >
                            ✓ {item.label} · Explorer ↗
                          </a>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {/* Quick product navigation cards */}
                  <div className="grid grid-3">
                    <article className="card stack">
                      <h3>Crédito en custodia</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Pide mercancía, fondea en custodia, confirma entrega y actualiza tu nivel en
                        vivo.
                      </p>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() => setSection("credito")}
                      >
                        Ir a Crédito y Pact
                      </button>
                    </article>

                    <article className="card stack">
                      <h3>Cobros en Bolívares</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Pago Móvil vía Coco, cierre del día hora Caracas y liquidación al proveedor
                        en Bs.
                      </p>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setSection("bolivares")}
                      >
                        Abrir flujo en Bs
                      </button>
                    </article>

                    <article className="card stack">
                      <h3>App móvil del comercio</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Catálogo, reposición automática, cierre diario y cobro en español sin jerga
                        técnica.
                      </p>
                      <Link href="/borrower" className={styles.secondaryBtn}>
                        Abrir vista Comercio →
                      </Link>
                    </article>
                  </div>
                </motion.div>
              ) : null}

              {section === "credito" ? (
                <motion.div
                  key="sec-credito"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <LiveDevnetRunner compact />
                </motion.div>
              ) : null}

              {section === "bolivares" ? (
                <motion.div
                  key="sec-bs"
                  className="stack"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <section className={styles.liveHero}>
                    <div className={styles.liveHeroInner}>
                      <span className={styles.devnetBadge}>Flujo Venezuela · Bolívares</span>
                      <h2 className={styles.heroTitle}>Cómo entran y salen los Bolívares</h2>
                      <p className={styles.heroSub}>
                        Tres pasos claros: tu cliente paga por Pago Móvil vía Coco, al cierre diario
                        (Caracas) se abona a tu Pact y el proveedor cobra en Bs vía Bolívar Connect.
                      </p>
                    </div>
                  </section>

                  <div className="grid grid-3">
                    <article className="card stack">
                      <span className="pill">Paso 1 · Cliente</span>
                      <h3>Pago Móvil vía Coco</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Cobra ventas al detal en bolívares sin salir de Fiapact.
                      </p>
                      <Link href="/borrower/checkout?tab=coco" className={styles.primaryBtn}>
                        Abrir cobro Pago Móvil →
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Paso 2 · Cierre</span>
                      <h3>Cierre del día (Caracas)</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Consolida ventas en Bs y efectivo y abona el 8% pactado a tu cuenta.
                      </p>
                      <Link href="/borrower/daily-close" className={styles.secondaryBtn}>
                        Abrir cierre del día →
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill pill-ok">Paso 3 · Proveedor</span>
                      <h3>Pago en Bs (Bolívar Connect)</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Distribuidora Aurora liquida su cobro directo a bolívares en sandbox real.
                      </p>
                      <div className="row" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className={styles.mintBtn}
                          disabled={bolivarBusy}
                          onClick={() => void testBolivarPayout()}
                        >
                          {bolivarBusy ? "Enviando…" : "Probar pago Bs"}
                        </button>
                        <Link href="/supplier" className={styles.secondaryBtn}>
                          Portal proveedor
                        </Link>
                      </div>
                      {bolivarMsg ? <p className="notice notice-ok">{bolivarMsg}</p> : null}
                    </article>
                  </div>
                </motion.div>
              ) : null}

              {section === "perfil" ? (
                <motion.div
                  key="sec-perfil"
                  className="stack"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="grid grid-2">
                    <section className="card stack">
                      <div className="card-head">
                        <h3>Mi cuenta conectada</h3>
                        <span className="pill pill-ok">
                          {auth.providerKind === "privy" ? "Privy" : "Solana Devnet"}
                        </span>
                      </div>
                      <dl className="kv">
                        <dt>Correo</dt>
                        <dd>{auth.email}</dd>
                        <dt>Dirección</dt>
                        <dd className="mono">
                          {auth.walletAddress ? shortAddr(auth.walletAddress) : "—"}
                        </dd>
                        <dt>Saldo SOL</dt>
                        <dd>{auth.solBalance !== null ? `${auth.solBalance.toFixed(4)} SOL` : "—"}</dd>
                        <dt>Saldo USDC prueba</dt>
                        <dd>
                          {auth.usdcBalance !== null ? `US$${auth.usdcBalance.toFixed(2)}` : "—"}
                        </dd>
                      </dl>
                      <div className="row" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className={styles.mintBtn}
                          disabled={auth.faucetBusy}
                          onClick={() => void auth.requestDevnetFaucet()}
                        >
                          {auth.faucetBusy ? "Recargando…" : "+ Recargar 0.04 SOL y 500 USDC"}
                        </button>
                        {auth.walletAddress ? (
                          <a
                            href={`https://explorer.solana.com/address/${auth.walletAddress}?cluster=devnet`}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.secondaryBtn}
                          >
                            Ver en Explorer ↗
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => void auth.logout()}
                        >
                          Cerrar sesión
                        </button>
                      </div>
                    </section>

                    <section className="card stack">
                      <div className="card-head">
                        <h3>Tu camino de niveles</h3>
                        <span className="pill pill-ok">
                          Nivel {snapshot?.carmen?.level ?? 2}
                        </span>
                      </div>
                      <dl className="kv">
                        <dt>Nivel 1</dt>
                        <dd>Tope US$100 · Inicio verificado</dd>
                        <dt>Nivel 2</dt>
                        <dd>Tope US$250 · Al completar 1 Pact a tiempo</dd>
                        <dt>Nivel 3</dt>
                        <dd>Tope US$500 · Historial constante sin atrasos</dd>
                      </dl>
                      <div className="row" style={{ gap: 8 }}>
                        <Link href="/profile#verificar-nivel" className={styles.primaryBtn}>
                          Verificar nivel directo en Devnet →
                        </Link>
                        <Link href="/borrower" className={styles.secondaryBtn}>
                          Ver perfil móvil
                        </Link>
                      </div>
                    </section>
                  </div>
                </motion.div>
              ) : null}

              {section === "explorar" ? (
                <motion.div
                  key="sec-explorar"
                  className="stack"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="grid grid-3">
                    <article className="card stack">
                      <span className="pill">Comercio · Móvil</span>
                      <h3>Mi perfil y niveles</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Panel principal móvil de Carmen con barra flotante inferior.
                      </p>
                      <Link href="/borrower" className={styles.primaryBtn}>
                        Abrir /borrower
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Comercio · Pedidos</span>
                      <h3>Catálogo de proveedores</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Pide mercancía verificada de Distribuidora Aurora en custodia.
                      </p>
                      <Link href="/borrower/catalog" className={styles.secondaryBtn}>
                        Abrir catálogo
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Comercio · Custodia</span>
                      <h3>Mi Pact y entrega</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Revisa el estado de tu pedido y confirma la mercancía recibida.
                      </p>
                      <Link href="/borrower/pact?stage=shipped" className={styles.secondaryBtn}>
                        Abrir Mi Pact
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Comercio · Automatización</span>
                      <h3>Reposición con topes</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Reglas de reposición automática y botón inmediato de apagado.
                      </p>
                      <Link href="/borrower/restock" className={styles.secondaryBtn}>
                        Abrir reposición
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Fondeador</span>
                      <h3>Marketplace de Pacts</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Vista de Luis para fondear Pacts nominativos y ver portafolio.
                      </p>
                      <Link href="/funder" className={styles.secondaryBtn}>
                        Abrir Fondeador
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Proveedor</span>
                      <h3>Portal Distribuidora Aurora</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Pedidos en custodia, despacho y cobro en bolívares.
                      </p>
                      <Link href="/supplier" className={styles.secondaryBtn}>
                        Abrir Proveedor
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Cumplimiento</span>
                      <h3>Panel del Oficial</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Confirmación de términos, disputas y controles de riesgo.
                      </p>
                      <Link href="/officer" className={styles.secondaryBtn}>
                        Abrir Oficial
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill pill-ok">Público</span>
                      <h3>Auditoría en cadena</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Verificación de huellas y rastro del dinero sin servidor.
                      </p>
                      <Link href="/audit" className={styles.secondaryBtn}>
                        Abrir Auditoría
                      </Link>
                    </article>

                    <article className="card stack">
                      <span className="pill">Recorrido</span>
                      <h3>Recorrido guiado</h3>
                      <p className="muted" style={{ margin: 0 }}>
                        Wizard paso a paso para nuevos usuarios del piloto.
                      </p>
                      <Link href="/start" className={styles.secondaryBtn}>
                        Abrir recorrido
                      </Link>
                    </article>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* Floating Obsidian Mobile Bottom Dock for /app */}
            <nav className={styles.mobileAppDock} aria-label="Navegación móvil de la App">
              {NAV_SECTIONS.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.mobileDockBtn} ${active ? styles.mobileDockBtnActive : ""}`}
                    onClick={() => setSection(item.id)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="app-mobile-dock-pill"
                        className={styles.mobileDockActiveBg}
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      />
                    ) : null}
                    <span className={styles.mobileDockLabel}>{item.short}</span>
                  </button>
                );
              })}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
