/**
 * /app — Single unified entry point: Privy/Solana Devnet Login + Full Interactive Contract Flow.
 */

import { OpsShell } from "../../components/site-shell";
import { UnifiedAppShell } from "./unified-app";

export const metadata = {
  title: "App · Solana Devnet en vivo — Fiapact",
};

export default function AppPage() {
  return (
    <OpsShell subtitle="App · Solana Devnet en vivo" showProvenance={false}>
      <UnifiedAppShell />
    </OpsShell>
  );
}
