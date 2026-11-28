/**
 * Landing: a clean demo launcher, not a marketing page (spec 004 §3.2).
 *
 * Five role cards plus the public audit page. No projections, no pool, no promise.
 */

import Link from "next/link";
import { OpsShell } from "../components/site-shell";

const ROLES = [
  {
    href: "/audit",
    title: "Auditoría pública",
    body: "El rastro del dinero completo, reconstruido desde los eventos del programa. Sin backend y sin confiar en esta interfaz.",
    action: "Verificar en cadena",
  },
  {
    href: "/borrower",
    title: "Carmen · quien pide",
    body: "Comprar para vender, confirmar la entrega, cobrar sus ventas y apagar la reposición automática.",
    action: "Entrar como Carmen",
  },
  {
    href: "/funder",
    title: "Luis · fondeador",
    body: "Ver un Pact con nombre y apellido, el desglose por producto y el rastro de cada movimiento.",
    action: "Entrar como Luis",
  },
  {
    href: "/supplier",
    title: "Distribuidora Aurora · proveedor",
    body: "Confirmar que el dinero está en custodia antes de despachar, y cobrar solo con la confirmación de Carmen.",
    action: "Entrar como Aurora",
  },
  {
    href: "/officer",
    title: "Oficial de cumplimiento",
    body: "Confirmar términos, resolver disputas, congelar líneas y frenar a los agentes.",
    action: "Entrar como oficial",
  },
];

export default function HomePage() {
  return (
    <OpsShell subtitle="El fiado que se paga solo">
      <div className="page-head">
        <div>
          <h1>Fiapact</h1>
          <p>
            Un Pact con nombre y apellido: tú pides lo que necesitas para vender, el dinero se paga
            directo al proveedor y queda en custodia del programa hasta que confirmes que llegó
            bien. Se devuelve con un porcentaje de cada venta.
          </p>
        </div>
        <div className="stack">
          <span className="pill pill-accent">Piloto localnet</span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
      </div>

      <section aria-labelledby="roles-titulo">
        <h2 id="roles-titulo">Recorrido de la demostración</h2>
        <div className="role-cards">
          {ROLES.map((role) => (
            <article className="role-card" key={role.href}>
              <h3>{role.title}</h3>
              <p>{role.body}</p>
              <Link href={role.href}>{role.action}</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="card" style={{ marginTop: "var(--space-5)" }} aria-labelledby="alcance">
        <div className="card-head">
          <h2 id="alcance">Qué es real y qué no</h2>
          <span className="pill">Honestidad del piloto</span>
        </div>
        <ul>
          <li>
            <strong>Cuentas y movimientos.</strong> Se ejecutan contra el programa en localnet. Esta
            vista sigue en modo fixture: los valores vienen de un conjunto de datos de prueba
            etiquetado y las acciones no se envían todavía.
          </li>
          <li>
            <strong>Verificación de identidad y sanciones.</strong> Simulada y con registro visible.
          </li>
          <li>
            <strong>Andreína.</strong> Solo pantalla: su compra productiva y sus cuotas fijas se
            muestran como hoja de ruta pendiente de revisión legal. No mueve nada.
          </li>
          <li>
            <strong>Nada de esto es dinero real.</strong> Son dólares digitales de prueba en un
            clúster de prueba.
          </li>
        </ul>
      </section>
    </OpsShell>
  );
}
