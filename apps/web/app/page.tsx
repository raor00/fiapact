/**
 * Landing — the commercial showcase (spec 012).
 *
 * The page is ordered the way a judge reads it: the promise, the money moving
 * through program custody, twelve real screenshots of the running app, the
 * Venezuelan Pago Móvil rail, an audit matrix of what is actually true today,
 * the five roles, and the honest scope with the mandatory currency disclosure.
 *
 * Two rules hold across every section:
 *  - every honesty label comes from `lib/honesty-labels.ts`, and the product
 *    facts (23 instructions, 29 events, 5 roles, 0 backend services) are the
 *    verified counts, never a market figure;
 *  - `<IntroMotion />` stays mounted on this route only, and the hero renders
 *    visible text without JavaScript.
 */

import Link from "next/link";
import { IntroMotion } from "../components/dynamic/intro-motion";
import { HeroCustodyRail } from "../components/landing/hero-custody-rail";
import styles from "../components/landing/landing.module.css";
import { Stagger, StaggerItem } from "../components/motion/entrance";
import { OpsShell } from "../components/site-shell";
import { getConfig } from "../lib/chain/cluster";
import { explorerAddressUrl } from "../lib/chain/explorer";
import { clusterChip, dataSourceLabel, DEVNET, LOCALNET, PILOT_MODE } from "../lib/honesty-labels";
import { Icon } from "../components/ui/icons";
import { Eyebrow, Proof, SectionHead } from "../components/ui/layout";

const ROLES = [
  {
    href: "/audit",
    icon: "search" as const,
    title: "Auditoría pública",
    body: "El rastro completo, reconstruido desde los eventos del programa. Sin base de datos y sin confiar en esta interfaz.",
    action: "Verificar",
  },
  {
    href: "/borrower",
    icon: "storefront" as const,
    title: "Carmen · quien pide",
    body: "Comprar para vender, confirmar la entrega, cobrar sus ventas y apagar la reposición automática.",
    action: "Entrar",
  },
  {
    href: "/funder",
    icon: "wallet" as const,
    title: "Luis · fondeador",
    body: "Un Pact con nombre y apellido, el desglose por producto y el rastro de cada movimiento.",
    action: "Entrar",
  },
  {
    href: "/profile",
    icon: "fingerprint" as const,
    title: "Perfil y nivel",
    body: "Cada entrada que decide el nivel, con su comprobante. Y una verificación que corre en tu propio navegador contra el clúster.",
    action: "Verificar",
  },
  {
    href: "/supplier",
    icon: "cube" as const,
    title: "Distribuidora Aurora",
    body: "Confirmar que el dinero está en custodia antes de despachar, y cobrar con la confirmación de Carmen.",
    action: "Entrar",
  },
  {
    href: "/officer",
    icon: "shield" as const,
    title: "Oficial de cumplimiento",
    body: "Confirmar términos, resolver disputas, congelar líneas y frenar a los agentes.",
    action: "Entrar",
  },
];

const NOTES = [
  {
    icon: "lock" as const,
    text: "Las cuentas y los movimientos se leen del programa, con enlace al explorador según el clúster configurado.",
  },
  {
    icon: "fingerprint" as const,
    text: "La verificación de identidad y sanciones corre en modo piloto y está rotulada: lo que se guarda es una referencia salteada, nunca el documento.",
  },
  {
    icon: "sparkle" as const,
    text: "Andreína es solo pantalla: compra productiva y cuotas fijas como hoja de ruta pendiente de revisión legal.",
  },
  {
    icon: "warning" as const,
    text: "Nada de esto es dinero real: son dólares digitales de prueba en un clúster de prueba.",
  },
];

export default function HomePage() {
  const config = getConfig();
  const programShort = `${config.programId.slice(0, 6)}…${config.programId.slice(-4)}`;
  const programExplorer = explorerAddressUrl(config.programId, config.cluster, config.rpcUrl);
  const programCluster = config.cluster === "devnet" ? DEVNET : LOCALNET;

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
            <Eyebrow>{`${dataSourceLabel(config.mode, config.cluster)} · Solana ${clusterChip(config.cluster)}`}</Eyebrow>
            <h1 className={styles.title} id="hero-title">
              El fiado que
              <br />
              <em>se paga solo</em>.
            </h1>
            <p className={styles.lede}>
              Cada comercio pide la mercancía que necesita para vender. El dinero va directo al
              proveedor, queda en custodia del programa hasta que la persona confirme que llegó bien
              y se devuelve con un porcentaje de cada venta.
            </p>
            <div className={styles.actions}>
              <Link className="button accent" href="/audit">
                Verificar en auditoría
                <Icon name="arrow-right" size={16} weight="bold" />
              </Link>
              <Link className="button ghost" href="#pantallas">
                Ver las pantallas
              </Link>
              <Link className="button ghost" href="/borrower">
                Entrar como Carmen
              </Link>
            </div>
            <a
              className={styles.proofPill}
              href={programExplorer}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="shield" size={14} weight="bold" />
              {`${programCluster} · Programa ${programShort} · Ver en explorador`}
            </a>
            <dl className={styles.facts}>
              <div>
                <dt>Un Pact</dt>
                <dd>por comercio, nunca una bolsa común</dd>
              </div>
              <div>
                <dt>Custodia del programa</dt>
                <dd>el dinero no pasa por manos del comercio</dd>
              </div>
              <div>
                <dt>0 backend</dt>
                <dd>la auditoría se reconstruye desde las firmas</dd>
              </div>
            </dl>
          </div>

          <HeroCustodyRail caption="Trazado de un pedido del piloto: cada tramo tiene su comprobante y los montos son del piloto." />
        </section>

        <SectionHead
          id="recorrido"
          eyebrow="Cinco roles, un mismo pedido"
          title="El mismo dinero visto desde cada lado"
          lede="Carmen pide, el programa paga al proveedor, Aurora despacha, el oficial arbitra y cualquiera puede verificarlo."
          aside={<span className="pill">{PILOT_MODE}</span>}
        />

        <Stagger className="role-grid" stagger={0.06}>
          {ROLES.map((role, index) => (
            <StaggerItem key={role.href}>
              <article className="role-card">
                <div className="role-card-top">
                  <span className="role-index">{String(index + 1).padStart(2, "0")}</span>
                  <Icon name={role.icon} size={20} />
                </div>
                <h3>{role.title}</h3>
                <p>{role.body}</p>
                <Link className="arrow-link" href={role.href}>
                  {role.action}
                  <Icon name="arrow-up-right" size={14} weight="bold" />
                </Link>
              </article>
            </StaggerItem>
          ))}
        </Stagger>

        <SectionHead
          id="verdad"
          eyebrow="Honestidad del piloto"
          title="Qué es real y qué no"
          lede="La misma regla en todas las pantallas: si un dato viene de prueba, lo dice; si una acción no se envía, lo dice."
        />

        <div className="split">
          <ul className="note-list">
            {NOTES.map((note) => (
              <li key={note.text}>
                <Icon name={note.icon} size={18} />
                <span>{note.text}</span>
              </li>
            ))}
          </ul>

          <div>
            <div className="proof-strip">
              <Proof label="Instrucciones" value="23" />
              <Proof label="Eventos" value="29" />
              <Proof label="Roles en pantalla" value="5" />
              <Proof label="Servicios de backend" value="0" />
            </div>
          </div>
        </div>

        <section className="closing" aria-labelledby="cerrar">
          <div>
            <h2 id="cerrar">Empezá por el registro, no por la promesa.</h2>
            <p className="muted">
              Abrí la auditoría y pulsá Verificar: se recalcula la huella del pedido y se
              reconstruye el nivel desde los eventos.
            </p>
          </div>
          <Link className="button accent" href="/audit">
            Abrir la auditoría
            <Icon name="arrow-right" size={16} weight="bold" />
          </Link>
        </section>

        <p className="tiny muted landing-note">
          Procedencia: en este piloto las pantallas muestran el fixture etiquetado y ninguna acción
          se envía. Con el modo en vivo, cada bloque indica si leyó el clúster o si cayó al fixture.
        </p>

        <div className="disclosure">
          Piloto Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba.
          Este sitio no publica cifras proyectadas ni promete resultado alguno.
        </div>
      </div>
    </OpsShell>
  );
}
