/**
 * Landing — the demo launcher (spec 004 §3.2) with the shared design foundation.
 *
 * Concept skeleton, not a finished marketing page: one hero, one honest money
 * trail schematic, the five role entries and the "what is real / what is not"
 * block. Every number here is a fixed product fact from the specs (29
 * instructions, 32 events, 5 roles, 0 backend services), never a market figure.
 */

import Link from "next/link";
import { Reveal, Stagger, StaggerItem } from "../components/motion/primitives";
import { OpsShell } from "../components/site-shell";
import { Icon } from "../components/ui/icons";
import { Eyebrow, Proof, SectionRule } from "../components/ui/layout";

const TRAIL = [
  { stage: "Fondeado", move: "Luis → custodia", amount: "US$80,00" },
  { stage: "En custodia", move: "custodia → pedido", amount: "US$80,00" },
  { stage: "Enviado", move: "nota de despacho", amount: "—" },
  { stage: "Liberado", move: "custodia → proveedor", amount: "US$80,00" },
  { stage: "Cobros", move: "ventas → devolución", amount: "US$33,60" },
];

const ROLES = [
  {
    href: "/audit",
    icon: "search" as const,
    title: "Auditoría pública",
    body: "El rastro del dinero reconstruido desde los eventos del programa. Sin base de datos y sin confiar en esta interfaz.",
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
    text: "Cuentas y movimientos del programa, con enlaces verificables al explorador según el clúster configurado.",
  },
  {
    icon: "fingerprint" as const,
    text: "Verificación de identidad y sanciones simulada y rotulada como tal; el contenido real es una referencia salteada.",
  },
  {
    icon: "sparkle" as const,
    text: "Andreína es solo pantalla: compra productiva y cuotas fijas como hoja de ruta pendiente de revisión legal.",
  },
  {
    icon: "warning" as const,
    text: "Nada de esto es dinero real. Son dólares digitales de prueba en un clúster de prueba.",
  },
];

export default function HomePage() {
  return (
    <OpsShell subtitle="El fiado que se paga solo">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <Eyebrow>Piloto localnet · datos de prueba</Eyebrow>
          <h1 className="hero-title" id="hero-title">
            El fiado que <em>se paga solo</em>.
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
          <p className="hero-meta">
            <span>Un Pact por comercio</span>
            <span>Sin datos personales en cadena</span>
            <span>Auditoría sin backend</span>
          </p>
        </div>

        <Reveal delay={0.1}>
          <div className="trail" aria-labelledby="trail-title">
            <div className="card-head">
              <h2 id="trail-title" style={{ fontSize: "var(--step-0)" }}>
                Trazado del dinero
              </h2>
              <span className="pill">Ejemplo</span>
            </div>
            <ol className="trail-list">
              {TRAIL.map((leg) => (
                <li key={leg.stage} data-done="true">
                  <span className="trail-stage">{leg.stage}</span>
                  <span className="trail-move">{leg.move}</span>
                  <span className="trail-amount">{leg.amount}</span>
                </li>
              ))}
            </ol>
            <p className="tiny muted" style={{ margin: "var(--space-3) 0 0" }}>
              Cada tramo tiene su comprobante; los montos son de un pedido de prueba.
            </p>
          </div>
        </Reveal>
      </section>

      <SectionRule>Recorrido de la demostración</SectionRule>
      <Stagger className="role-cards">
        {ROLES.map((role) => (
          <StaggerItem key={role.href}>
            <article className="role-card">
              <Icon name={role.icon} size={22} />
              <h3>{role.title}</h3>
              <p>{role.body}</p>
              <Link href={role.href}>
                {role.action}
                <Icon name="arrow-up-right" size={14} weight="bold" />
              </Link>
            </article>
          </StaggerItem>
        ))}
      </Stagger>

      <SectionRule>Qué es real y qué no</SectionRule>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <Reveal>
          <ul className="note-list">
            {NOTES.map((note) => (
              <li key={note.text}>
                <Icon name={note.icon} size={18} />
                <span>{note.text}</span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={0.08}>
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
        </Reveal>
      </div>

      <div className="disclosure">
        Piloto Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba.
        Este sitio no publica cifras proyectadas ni promete resultado alguno.
      </div>
    </OpsShell>
  );
}
