"use client";

/**
 * Borrower error boundary.
 *
 * Says what happened in plain Spanish, never dumps a stack trace in front of
 * Carmen, and offers the two useful exits: retry this screen, or go back to the
 * profile. The technical detail stays in the console for whoever is debugging.
 */

import Link from "next/link";
import { useEffect } from "react";
import { PILOT_MODE } from "../../lib/honesty-labels";

export default function BorrowerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[borrower]", error);
  }, [error]);

  return (
    <section className="card" aria-labelledby="error-titulo">
      <div className="card-head">
        <h1 id="error-titulo" style={{ fontSize: "var(--step-2)" }}>
          No pudimos cargar esta pantalla
        </h1>
        <span className="pill pill-warn">{PILOT_MODE}</span>
      </div>
      <p>
        Puede ser un problema momentáneo de la demostración. No se movió dinero ni se perdió
        ningún dato tuyo.
      </p>
      <div className="row">
        <button type="button" onClick={reset}>
          Intentar de nuevo
        </button>
        <Link className="button ghost" href="/borrower">
          Volver a mi perfil
        </Link>
      </div>
    </section>
  );
}
