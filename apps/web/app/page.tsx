/**
 * Landing — the commercial showcase (spec 012, density corrected).
 *
 * The page leads with the product: the promise, one Pact moving through program
 * custody, twelve real screenshots of the running app, the Venezuelan Pago Móvil
 * rail, an audit matrix of what is actually true today, the five roles, and the
 * honest scope with the mandatory currency disclosure.
 *
 * Two rules hold across every section:
 *  - every honesty label comes from `lib/honesty-labels.ts`, and the product
 *    facts (23 instructions, 29 events, 5 roles) are the verified counts, never a
 *    market figure. The backend fact is always qualified: custody and audit run
 *    with no server, while three lightweight Next API routes cover the bolívar
 *    payout and its webhook in the Bolívar Connect sandbox plus the live dynamic
 *    events feed.
 *  - `<IntroMotion />` stays mounted on this route only, and the hero renders
 *    visible text without JavaScript.
 *
 * Copy is deliberately short: the screenshots argue, the sentences only label.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { IntroMotion } from "../components/dynamic/intro-motion";
import { CocoRailSection } from "../components/landing/coco-rail-section";
import { HeroCustodyRail } from "../components/landing/hero-custody-rail";
import styles from "../components/landing/landing.module.css";
import { RequirementsMatrix } from "../components/landing/requirements-matrix";
import { ScrollItem, ScrollReveal, ScrollStagger } from "../components/landing/scroll-reveal";
import { ScreenshotGallery } from "../components/landing/screenshot-gallery";
import { SHOWCASE_SHOTS } from "../components/landing/showcase-data";
import { Press } from "../components/motion/primitives";
import { InstallPwaButton } from "../components/pwa";
import { OpsShell } from "../components/site-shell";
import { getConfig } from "../lib/chain/cluster";
import { explorerAddressUrl } from "../lib/chain/explorer";
import {
  clusterChip,
  dataSourceLabel,
  DEVNET,
  LOCALNET,
  PILOT,
  PILOT_LC,
} from "../lib/honesty-labels";
import { Icon, type IconName } from "../components/ui/icons";
import { Eyebrow } from "../components/ui/layout";

type Role = {
  href: string;
  icon: IconName;
  title: string;
  body: string;
  action: string;
  /** Verification roles are the ones that can be checked from the browser. */
  trust?: boolean;
};

const ROLES: Role[] = [
  {
    href: "/audit",
    icon: "search",
    title: "Auditoría pública",
    body: "El rastro completo, sin base de datos.",
    action: "Verificar",
    trust: true,
  },
  {
    href: "/borrower",
    icon: "storefront",
    title: "Carmen · quien pide",
    body: "Comprar, confirmar la entrega, cobrar sus ventas.",
    action: "Entrar",
  },
  {
    href: "/funder",
    icon: "wallet",
    title: "Luis · fondeador",
    body: "Pacts con nombre y desglose por producto.",
    action: "Entrar",
  },
  {
    href: "/profile",
    icon: "fingerprint",
    title: "Perfil y nivel",
    body: "Cada entrada del nivel, verificable en tu navegador.",
    action: "Verificar",
    trust: true,
  },
  {
    href: "/supplier",
    icon: "cube",
    title: "Distribuidora Aurora",
    body: "Custodia a la vista antes de despachar.",
    action: "Entrar",
  },
  {
    href: "/officer",
    icon: "shield",
    title: "Oficial de cumplimiento",
    body: "Confirmar términos, arbitrar disputas, congelar líneas.",
    action: "Entrar",
  },
];

/**
 * Which capture files exist right now. The gallery keeps its 12-shot contract and
 * its reserved boxes either way: a file that the capture lane has not produced yet
 * renders a flat `Pendiente` frame instead of a broken image, so nothing is faked
 * and nothing shifts.
 */
function captureAvailability(): Record<string, boolean> {
  return Object.fromEntries(
    SHOWCASE_SHOTS.map((shot) => [
      shot.id,
      existsSync(join(process.cwd(), "public", "showcase", shot.file)),
    ]),
  );
}

export default function HomePage() {
  const config = getConfig();
  const availableShots = captureAvailability();
  const programShort = `${config.programId.slice(0, 6)}…${config.programId.slice(-4)}`;
  const programExplorer = explorerAddressUrl(config.programId, config.cluster, config.rpcUrl);
  const programCluster = config.cluster === "devnet" ? DEVNET : LOCALNET;
  const dataSource = dataSourceLabel(config.mode, config.cluster);

  /** A route that can be re-checked against the cluster says so; the rest is pilot. */
  const roleSource = (role: Role) => (role.trust ? dataSource : PILOT);

  const counts = [
    { label: "Instrucciones", value: "23" },
    { label: "Eventos", value: "29" },
    { label: "Roles en pantalla", value: "5" },
    { label: "Rutas API", value: "3", trust: true },
  ];

  const notes = [
    {
      icon: "lock" as IconName,
      text: `Las cuentas se leen directo del programa en ${programCluster}, con enlace al explorador.`,
    },
    {
      icon: "fingerprint" as IconName,
      text: `Identidad y sanciones corren en ${PILOT_LC}: en cadena solo una referencia salteada.`,
    },
    {
      icon: "sparkle" as IconName,
      text: "Andreína es solo pantalla: cuotas fijas pendientes de revisión legal.",
    },
  ];

  return (
    <OpsShell subtitle="El fiado que se paga solo" showProvenance={false}>
      {/* Spec 011 §5: mounted on the landing only, never on /borrower/**. */}
      <IntroMotion />
      <div className={styles.landing}>
        <section
          className={`${styles.section} ${styles.hero}`}
          id="inicio"
          aria-labelledby="hero-title"
        >
          <div className={styles.heroCopy}>
            <Eyebrow>{`${dataSource} · Solana ${clusterChip(config.cluster)}`}</Eyebrow>
            <h1 className={styles.title} id="hero-title">
              El fiado que
              <br />
              <em>se paga solo</em>.
            </h1>
            <p className={styles.lede}>
              Cada comercio pide la mercancía que necesita. El dinero va al proveedor y espera en
              custodia del programa hasta que la persona confirma que llegó bien.
            </p>
            <div className={styles.actions}>
              <Link className="button accent" href="/start">
                Abrir app piloto
                <Icon name="arrow-right" size={16} weight="bold" />
              </Link>
              <Link className="button ghost" href="/audit">
                Verificar en auditoría
              </Link>
              <Link className="button ghost" href="#pantallas">
                Ver las pantallas
              </Link>
              <Link className="button ghost" href="/borrower">
                Entrar como Carmen
              </Link>
            </div>
            <a className={styles.proofPill} href={programExplorer} target="_blank" rel="noreferrer">
              <Icon name="shield" size={14} weight="bold" />
              {`${programCluster} · Programa ${programShort} · Ver en explorador`}
            </a>
            <dl className={styles.facts}>
              <div>
                <dt>Un Pact</dt>
                <dd>por comercio, nunca una bolsa común</dd>
              </div>
              <div>
                <dt>Liberado al confirmar</dt>
                <dd>solo con la confirmación de la entrega</dd>
              </div>
              <div>
                <dt>Auditoría sin servidor</dt>
                <dd>se reconstruye desde las firmas</dd>
              </div>
            </dl>
          </div>

          <HeroCustodyRail caption="Trazado de un pedido del piloto." />
        </section>

        <ScreenshotGallery available={availableShots} />

        <CocoRailSection checkoutAvailable={availableShots["04"] !== false} />

        <RequirementsMatrix programExplorer={programExplorer} programShort={programShort} />

        <section className={styles.section} id="recorrido" aria-labelledby="recorrido-title">
          <header className={styles.head}>
            <div>
              <p className="eyebrow">Cinco roles, un mismo pedido</p>
              <h2 className={styles.headTitle} id="recorrido-title">
                El mismo dinero desde cada lado
              </h2>
              <p className={styles.headLede}>
                Carmen pide y el programa paga al proveedor.
              </p>
            </div>
          </header>

          <ScrollStagger className={styles.roleGrid} stagger={0.06}>
            {ROLES.map((role, index) => (
              <ScrollItem key={role.href} className={styles.roleCell}>
                <Press className={styles.rolePress}>
                  <article className={styles.roleCard}>
                    <div className={styles.roleTop}>
                      <span className={styles.roleIndex}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Icon name={role.icon} size={20} />
                    </div>
                    <h3 className={styles.roleTitle}>{role.title}</h3>
                    <p className={styles.roleBody}>{role.body}</p>
                    <div className={styles.roleFoot}>
                      <Link className={styles.roleLink} href={role.href}>
                        {role.action}
                        <Icon name="arrow-up-right" size={12} weight="bold" />
                      </Link>
                      <span className={styles.roleTags}>
                        {role.trust ? (
                          <span className={styles.roleTag} data-trust="true">
                            Verificable
                          </span>
                        ) : null}
                        <span className={styles.roleTag}>{roleSource(role)}</span>
                      </span>
                    </div>
                  </article>
                </Press>
              </ScrollItem>
            ))}
          </ScrollStagger>
        </section>

        <section className={styles.section} id="verdad" aria-labelledby="verdad-title">
          <header className={styles.head}>
            <div>
              <p className="eyebrow">Alcance honesto</p>
              <h2 className={styles.headTitle} id="verdad-title">
                Qué es real y qué no
              </h2>
              <p className={styles.headLede}>Los números son del programa desplegado.</p>
            </div>
          </header>

          <ScrollReveal className={styles.proofReveal}>
            <dl className={styles.proofStrip}>
              {counts.map((count) => (
                <div className={styles.proofCell} key={count.label}>
                  <dt>{count.label}</dt>
                  <dd data-trust={count.trust ? "true" : "false"}>{count.value}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.backendNote}>
              Sin backend para la custodia y la auditoría en Solana · 3 rutas API livianas: pago y
              webhook del sandbox de Bolívar Connect, y el feed de eventos dinámicos
            </p>
          </ScrollReveal>

          <div className={styles.truthGrid}>
            <ScrollReveal>
              <ul className={styles.notes}>
                {notes.map((note) => (
                  <li className={styles.noteItem} key={note.text}>
                    <Icon name={note.icon} size={18} />
                    <span>{note.text}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>

            <ScrollReveal delay={0.06} className={styles.closing}>
              <div>
                <h2 className={styles.closingTitle}>Empieza por el registro, no por la promesa.</h2>
                <p className={styles.closingLede}>
                  {`Verifica el nivel contra ${programCluster} desde tu navegador, sin servidor.`}
                </p>
              </div>
              <div className={styles.closingActions}>
                <Link className="button accent" href="/audit">
                  Abrir la auditoría
                  <Icon name="arrow-right" size={16} weight="bold" />
                </Link>
                <Link className="button ghost" href="/profile#verificar-nivel">
                  Verificar nivel
                </Link>
              </div>
            </ScrollReveal>
          </div>

          <div className={styles.installRow}>
            <InstallPwaButton />
          </div>

          <p className={styles.disclosure}>
            {`${PILOT} Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba. Este sitio no publica cifras proyectadas ni promete resultado alguno.`}
          </p>
        </section>
      </div>
    </OpsShell>
  );
}
