/**
 * /live — Real Solana Devnet End-to-End Contract Runner.
 */

import { OpsShell } from "../../components/site-shell";
import { LiveDevnetRunner } from "./live-runner";

export const metadata = {
  title: "Contrato en vivo · Solana Devnet — Fiapact",
};

export default function LivePage() {
  return (
    <OpsShell subtitle="Contrato en vivo · Solana Devnet" showProvenance={false}>
      <LiveDevnetRunner />
    </OpsShell>
  );
}
