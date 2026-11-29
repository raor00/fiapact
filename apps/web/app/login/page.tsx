/**
 * /login — Privy + Solana Devnet Login & On-Chain Account Creation.
 */

import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Login · Privy & Solana Devnet — Fiapact",
};

export default function LoginPage() {
  return (
    <OpsShell subtitle="Login · Privy & Solana Devnet">
      <div className="page-head">
        <div>
          <h1>Login</h1>
          <p>
            Crea tu cuenta con Privy o wallet embebida en Solana Devnet, fondea USDC de prueba y
            ejecuta transacciones reales verificables en Solana Explorer.
          </p>
        </div>
        <Link href="/live" className="pill pill-ok">
          Contrato en vivo · Devnet →
        </Link>
      </div>

      <LoginForm />
    </OpsShell>
  );
}
