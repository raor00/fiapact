/**
 * Landing — the demo launcher (spec 004 §3.2) on the shared foundation.
 *
 * The signature visual is the custody rail: one order's money moving stop by
 * stop, because the whole product claim is "your money is somewhere specific,
 * and you can check it". Every number here is a fixed product fact from the
 * specs (29 instructions, 32 events, 5 roles, 0 backend services), never a
 * market figure.
 */

import Link from "next/link";
import { IntroMotion } from "../components/dynamic/intro-motion";
import { Reveal, RevealOnScroll, Stagger, StaggerItem } from "../components/motion/entrance";
import { CapitalRail } from "../components/motion/primitives";
import { OpsShell } from "../components/site-shell";
import { getConfig } from "../lib/chain/cluster";
import { clusterChip, PILOT_MODE } from "../lib/honesty-labels";
import { Icon } from "../components/ui/icons";
import { Depth, Eyebrow, Proof, SectionHead } from "../components/ui/layout";

const RAIL_STOPS = [
  {
    stage: "Fondeado",
    move: "Luis → custodia",
    amount: "US$80,00",
    detail: "El fondeador entrega el monto del Pact, no la persona que pide.",
  },
  {
    stage: "En custodia",
    move: "custodia → pedido",
    amount: "US$80,00",
    detail: "El dinero queda en una cuenta del programa, atada a ese pedido.",
  },
  {
    stage: "Enviado",
    move: "nota de despacho",
    amount: null,
    detail: "El proveedor avisa que despachó; aquí no se mueve dinero.",
  },
  {
    stage: "Liberado",
    move: "custodia → proveedor",
    amount: "US$80,00",
    detail: "Se paga al proveedor solo cuando la persona confirma la entrega.",
  },
  {
    stage: "Cobros",
    move: "ventas → devolución",
    amount: "US$33,60",
    detail: "Cada venta devuelve un porcentaje, sin que haya que acordarse.",
  },
];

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
  return (
    <OpsShell subtitle="El fiado que se paga solo" showProvenance={false}>
      {/* Spec 011 §5: mounted on the landing only, never on /borrower/**. */}
      <IntroMotion />
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <Eyebrow>{`Piloto · ${clusterChip(config.cluster)}`}</Eyebrow>
          <h1 className="hero-title" id="hero-title">
            El fiado que
            <br />
            <em>se paga solo</em>.
          </h1>
          <p className="hero-lede">
            Cada comercio pide la mercancía que necesita para vender. El dinero se le paga directo
            al proveedor y queda en custodia del programa hasta que la persona confirme que llegó
            bien. Se devuelve con un porcentaje de cada venta.
          </p>
          <div className="hero-actions">
            <Link className="button accent" href="/audit">
              Verificar el rastro del dinero
              <Icon name="arrow-right" size={16} weight="bold" />
            </Link>
            <Link className="button ghost" href="/borrower">
              Entrar como Carmen
            </Link>
          </div>
          <dl className="hero-facts">
            <div>
              <dt>Un Pact</dt>
              <dd>por comercio, nunca una bolsa común</dd>
            </div>
            <div>
              <dt>0 datos personales</dt>
              <dd>en cadena: solo indicadores</dd>
            </div>
            <div>
              <dt>Sin backend</dt>
              <dd>la auditoría se reconstruye desde las firmas</dd>
            </div>
          </dl>
        </div>

        <Reveal className="hero-visual" delay={0.14}>
          <Depth>
            <CapitalRail
              stops={RAIL_STOPS}
              caption="Trazado de un pedido del piloto. Cada tramo tiene su comprobante y los montos son del piloto."
            />
          </Depth>
        </Reveal>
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
        <RevealOnScroll>
          <ul className="note-list">
            {NOTES.map((note) => (
              <li key={note.text}>
                <Icon name={note.icon} size={18} />
                <span>{note.text}</span>
              </li>
            ))}
          </ul>
        </RevealOnScroll>

        <RevealOnScroll delay={0.08}>
          <div className="proof-strip">
            <Proof label="Instrucciones" value="29" />
            <Proof label="Eventos" value="32" />
            <Proof label="Roles en pantalla" value="5" />
            <Proof label="Servicios de backend" value="0" />
          </div>
          <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
            La auditoría se reconstruye desde las firmas del programa: si esta interfaz desaparece,
            la cadena sigue contando lo mismo.
          </p>
        </RevealOnScroll>
      </div>

      <section className="closing" aria-labelledby="cerrar">
        <div>
          <h2 id="cerrar">Empezá por el registro, no por la promesa.</h2>
          <p className="muted">
            Abrí la auditoría y pulsá Verificar: se recalcula la huella del pedido y se reconstruye
            el nivel desde los eventos.
          </p>
        </div>
        <Link className="button accent" href="/audit">
          Abrir la auditoría
          <Icon name="arrow-right" size={16} weight="bold" />
        </Link>
      </section>

      <p className="tiny muted landing-note">
        Procedencia: en este piloto las pantallas muestran el fixture etiquetado y ninguna acción se
        envía. Con el modo en vivo, cada bloque indica si leyó el clúster o si cayó al fixture.
      </p>

      <div className="disclosure">
        Piloto Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba.
        Este sitio no publica cifras proyectadas ni promete resultado alguno.
      </div>
    </OpsShell>
  );
}
