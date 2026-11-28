/**
 * /login — funder access (spec 004 §3.2 W1, §4.3 step 1).
 *
 * Email only. The KYC/AML and sanctions result is a labelled simulated service
 * and lives next to the access card, never inside marketing copy.
 */

import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { getChainAdapter } from "../../lib/chain/adapter";
import { PILOT, PILOT_LC } from "../../lib/honesty-labels";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Acceso fondeador — Fiapact",
};

export default async function LoginPage() {
  const funder = await getChainAdapter().getFunderProfile();
  return (
    <OpsShell subtitle="Acceso fondeador">
      <div className="page-head">
        <div>
          <h1>Acceso fondeador</h1>
          <p>
            Entras con tu correo. No hay frase secreta que guardar, ni extensión que instalar, ni
            pantalla de «conectar».
          </p>
        </div>
        <span className="pill pill-ok">Screening {PILOT_LC} · fail-closed</span>
      </div>

      <div className="grid grid-2">
        <LoginForm />

        <section className="card" aria-labelledby="kyc">
          <div className="card-head">
            <h2 id="kyc">Tu verificación</h2>
            <span className="pill">{PILOT}</span>
          </div>
          <dl className="kv">
            <dt>Fondeador</dt>
            <dd>
              {funder.label} · {funder.kycVerified ? "identidad verificada" : "verificación pendiente"} ·
              persona ficticia del piloto
            </dd>
            <dt>Identidad (KYC)</dt>
            <dd>
              <span className="pill pill-ok">Verificado · {PILOT_LC}</span>
            </dd>
            <dt>Sanciones y PEP</dt>
            <dd>{funder.screeningNote}</dd>
            <dt>Alcance</dt>
            <dd>Un Pact por comercio; nunca una bolsa común</dd>
          </dl>
          <p className="tiny muted">
            KYC/AML y sanciones no consultan a un proveedor real en este piloto: el resultado se
            marca «Piloto». No se publica ningún dato personal: solo indicadores y referencias
            salteadas.
          </p>
          <p className="tiny muted" style={{ margin: 0 }}>
            <Link href="/funder">Continuar a los Pacts disponibles</Link>
          </p>
        </section>
      </div>
    </OpsShell>
  );
}
