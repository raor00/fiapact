"use client";

/**
 * Demo email access (spec 004 §3.2 W1). No password, no seed phrase, no
 * extension prompt. The exchange is labelled as simulated: it stores nothing.
 */

import Link from "next/link";
import { useState } from "react";

export function LoginForm() {
  const [email, setEmail] = useState("luis.demo@example.test");
  const [sent, setSent] = useState(false);

  return (
    <div className="stack">
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          setSent(true);
        }}
        aria-labelledby="acceso"
      >
        <h2 id="acceso">Acceso demo (simulado)</h2>
        <p className="tiny muted">
          En el piloto este paso es simulado: no se envía ningún correo y no se guarda la dirección.
        </p>
        <div className="field">
          <label className="label" htmlFor="email">
            Correo del fondeador
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <button type="submit">Entrar</button>
        <div aria-live="polite" style={{ marginTop: "var(--space-3)" }}>
          {sent ? (
            <p className="notice notice-ok" style={{ margin: 0 }}>
              Listo. Entraste como Luis (fondeador ficticio del piloto).{" "}
              <Link href="/funder">Ver los Pacts disponibles</Link>.
            </p>
          ) : null}
        </div>
      </form>
    </div>
  );
}
