/**
 * State pills. Green is a state, never decoration (docs/brand.md §3):
 * paid, delivered, closed and level-up only.
 */

import type { OrderState, PactState } from "../lib/chain/types";
import { PILOT_LC, PILOT_MODE } from "../lib/honesty-labels";

const PACT_LABELS: Record<PactState, { text: string; tone: string }> = {
  Draft: { text: "En revisión", tone: "pill" },
  Listed: { text: "Buscando fondeo", tone: "pill pill-accent" },
  Funded: { text: "Fondeado", tone: "pill" },
  SupplierPaid: { text: "Pagado al proveedor", tone: "pill pill-ok" },
  Repaying: { text: "Pagándose con tus ventas", tone: "pill" },
  Repaid: { text: "Pagado completo", tone: "pill pill-ok" },
  Frozen: { text: "Línea pausada", tone: "pill pill-warn" },
  Defaulted: { text: "Incumplido", tone: "pill pill-alert" },
  Cancelled: { text: "Devuelto al fondeador", tone: "pill pill-warn" },
};

const ORDER_LABELS: Record<OrderState, { text: string; tone: string }> = {
  Draft: { text: "Pedido en revisión", tone: "pill" },
  Escrowed: { text: "Pagado y en custodia", tone: "pill pill-accent" },
  Shipped: { text: "Enviado", tone: "pill" },
  Released: { text: "Liberado", tone: "pill pill-ok" },
  Refunded: { text: "Reembolsado", tone: "pill pill-warn" },
  Disputed: { text: "En disputa", tone: "pill pill-alert" },
};

export function PactStatePill({ state }: { state: PactState }) {
  const entry = PACT_LABELS[state];
  return <span className={entry.tone}>{entry.text}</span>;
}

export function OrderStatePill({ state }: { state: OrderState }) {
  const entry = ORDER_LABELS[state];
  return <span className={entry.tone}>{entry.text}</span>;
}

export function VerifiedPill({ verified, label }: { verified: boolean; label: string }) {
  return (
    <span className={verified ? "pill pill-ok" : "pill pill-warn"}>
      {verified ? `Verificado · ${PILOT_LC}` : `${label} · pendiente`}
    </span>
  );
}

export function FixturePill() {
  return <span className="pill">{PILOT_MODE}</span>;
}

export function AgentPill() {
  return <span className="pill pill-agent">Agente</span>;
}
