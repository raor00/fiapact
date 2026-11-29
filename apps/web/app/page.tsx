/**
 * `/` — Fiapact commercial landing: brief, immersive, animated, single clear CTA ("Abrir App").
 */

import Link from "next/link";
import { FiapactLogo } from "../components/brand/fiapact-logo";
import { HeroCustodyRail } from "../components/landing/hero-custody-rail";
import { HowItWorksImmersive } from "../components/landing/how-it-works-immersive";
import howStyles from "../components/landing/how-it-works.module.css";
import styles from "../components/landing/landing.module.css";
import { IntroMotion } from "../components/dynamic/intro-motion";
import { OpsShell } from "../components/site-shell";
import { Icon } from "../components/ui/icons";
import { getConfig } from "../lib/chain/cluster";
import { explorerAddressUrl } from "../lib/chain/explorer";
import { clusterChip } from "../lib/honesty-labels";

export default function HomePage() {
  const config = getConfig();
  const programShort = `${config.programId.slice(0, 6)}…${config.programId.slice(-4)}`;
  const programExplorer = explorerAddressUrl(config.programId, config.cluster, config.rpcUrl);

  return (
    <OpsShell subtitle="El fiado que se paga solo" showProvenance={false}>
      <IntroMotion />
      <div className={styles.landing}>
        {/* 1 · Obsidian Commercial Hero */}
        <section
          className={`${styles.section} ${styles.heroStage}`}
          id="inicio"
          aria-labelledby="hero-title"
        >
          <div className={styles.heroCopy}>
            <div className={styles.heroBrandRow}>
              <FiapactLogo size={36} inverted animated />
              <a
                className={styles.heroLiveBadge}
                href={programExplorer}
                target="_blank"
                rel="noreferrer"
              >
                <span className={styles.heroLiveDot} aria-hidden="true" />
                {`Solana ${clusterChip(config.cluster)} · ${programShort}`}
              </a>
            </div>

            <h1 className={styles.heroStageTitle} id="hero-title">
              El fiado que
              <br />
              <em>se paga solo</em>.
            </h1>

            <p className={styles.heroStageLede}>
              Financiamos mercancía directo al proveedor en custodia programable. Confirmas tu
              entrega, cobras en bolívares o dólares digitales y tu nivel sube solo en Solana.
            </p>

            <div className={styles.actions}>
              <Link className={styles.heroPrimaryBtn} href="/app">
                Abrir App
                <Icon name="arrow-right" size={16} weight="bold" />
              </Link>
              <Link className={styles.heroSecondaryBtn} href="#como-funciona">
                Cómo funciona
              </Link>
            </div>

            <dl className={styles.heroPillars}>
              <div className={styles.heroPillar} data-tone="cyan">
                <dt>Custodia verificable</dt>
                <dd>El proveedor cobra solo al confirmar tu entrega</dd>
              </div>
              <div className={styles.heroPillar} data-tone="mint">
                <dt>Crece con tus ventas</dt>
                <dd>Tu nivel y tu tope suben solos al cumplir</dd>
              </div>
              <div className={styles.heroPillar} data-tone="purple">
                <dt>100% testeable hoy</dt>
                <dd>Login con Privy + transacciones reales en Devnet</dd>
              </div>
            </dl>
          </div>

          <div className={styles.heroRailWrap}>
            <HeroCustodyRail caption="Así viaja cada Pact en custodia." />
          </div>
        </section>

        {/* 2 · Immersive Animated Walkthrough */}
        <HowItWorksImmersive />

        {/* 3 · Compact Open-Source Solana Devnet Proof & Final CTA */}
        <section className={howStyles.proofBanner} aria-labelledby="proof-title">
          <div className="stack" style={{ gap: 10 }}>
            <p className={howStyles.kicker} style={{ margin: 0 }}>
              Contrato abierto y verificable
            </p>
            <h2
              id="proof-title"
              style={{
                margin: 0,
                fontSize: "clamp(1.4rem, 1.1rem + 1.2vw, 2rem)",
                letterSpacing: "-0.03em",
              }}
            >
              Pruébalo ahora en Solana Devnet
            </h2>
            <p className="muted" style={{ margin: 0, maxWidth: "52ch" }}>
              Entra a la App con Privy o wallet embebida, recibe USDC de prueba y ejecuta todo el
              ciclo con firmas verificables en Solana Explorer.
            </p>
            <div className="row" style={{ gap: 10, marginTop: 6 }}>
              <Link href="/app" className={howStyles.openAppBtn}>
                Abrir App →
              </Link>
              <Link href="/profile#verificar-nivel" className="pill">
                Verificar nivel sin servidor
              </Link>
              <a
                href={programExplorer}
                target="_blank"
                rel="noreferrer"
                className="pill"
              >
                Solana Explorer ↗
              </a>
            </div>
          </div>

          <div className={howStyles.proofNums}>
            <div className={howStyles.proofNumCard}>
              <strong>23</strong>
              <span>Instrucciones</span>
            </div>
            <div className={howStyles.proofNumCard}>
              <strong>29</strong>
              <span>Eventos en cadena</span>
            </div>
            <div className={howStyles.proofNumCard}>
              <strong>31/31</strong>
              <span>Pruebas en verde</span>
            </div>
          </div>
        </section>
      </div>
    </OpsShell>
  );
}
