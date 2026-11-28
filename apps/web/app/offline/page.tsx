/**
 * /offline — the one page the service worker can always answer.
 *
 * Two rules:
 *  1. It states that the state of the Pact is unknown right now. It never shows
 *     a balance, a movement or a "last updated" stamp, because those would be a
 *     cached guess presented as current.
 *  2. It is plain Venezuelan Spanish for the borrower: no wallet, no
 *     blockchain, no hash, no transaction. "Piloto" and the mandatory
 *     "dólares digitales de prueba" disclosure carry the honesty, exactly as on
 *     every other borrower screen.
 *
 * No data fetching at all: this page must render from a precache with the
 * network gone, so it stays a static server component.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { PILOT_MODE } from "../../lib/honesty-labels";

export const metadata: Metadata = {
  title: "Sin conexión",
  description:
    "Aviso del piloto Fiapact cuando el teléfono no tiene conexión. No muestra saldos ni movimientos.",
};

export default function OfflinePage() {
  return (
    <main className="page page-narrow">
      <div className="page-head">
        <div>
          <p className="eyebrow">{PILOT_MODE}</p>
          <h1>Sin conexión</h1>
          <p>
            Ahora mismo el teléfono no llega al servidor del piloto, así que <strong>no podemos
            confirmar el estado de tu Pact</strong>. Esta pantalla no muestra saldos, movimientos ni
            fechas: no queremos que un dato guardado parezca el de hoy.
          </p>
        </div>
        <span className="pill pill-warn">Sin señal</span>
      </div>

      <div className="stack">
        <section className="card">
          <h2>Qué puedes hacer</h2>
          <ul>
            <li>Revisa la señal o el wifi y vuelve a intentar.</li>
            <li>
              Si estás en un lugar sin datos, espera a tener conexión: en cuanto vuelva, la página
              se carga de nuevo desde el servidor y ves el estado real de tu Pact.
            </li>
            <li>
              Nada de lo que hagas aquí queda guardado: este aviso no registra movimientos ni
              confirma entregas.
            </li>
          </ul>
        </section>

        <section className="card">
          <h2>Cuando vuelva la conexión</h2>
          <p>
            Puedes entrar al inicio o directo a tu perfil. El estado que veas será el que lea el
            servidor en ese momento, no una copia vieja del teléfono.
          </p>
          <div className="stack">
            <Link className="button" href="/">
              Volver al inicio
            </Link>
            <Link className="button ghost" href="/borrower">
              Ir a mi perfil
            </Link>
          </div>
        </section>

        <p className="mono">
          Modo piloto · dólares digitales de prueba. No es dinero real. Cada Pact vive en Devnet
          mientras dure el piloto.
        </p>
      </div>
    </main>
  );
}
