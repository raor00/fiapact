/**
 * Borrower 404. Plain Spanish, one way back, no technical vocabulary.
 */

import Link from "next/link";

export default function BorrowerNotFound() {
  return (
    <section className="card" aria-labelledby="no-encontrado">
      <h1 id="no-encontrado" style={{ fontSize: "var(--step-2)" }}>
        No encontramos esa pantalla
      </h1>
      <p>
        Puede que el enlace esté viejo. Desde tu perfil puedes llegar a todo lo que necesitas:
        comprar para vender, tu Pact, cobrar una venta, el cierre del día y la reposición.
      </p>
      <Link className="button" href="/borrower">
        Ir a mi perfil
      </Link>
    </section>
  );
}
