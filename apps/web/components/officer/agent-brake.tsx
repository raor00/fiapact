"use client";

/**
 * Agent brake for /officer (spec 004 §3.2 W5, §4.5).
 *
 * Two different brakes, never confused: the platform-wide pause stops every
 * restock agent, while revoking one policy is local to Carmen. Both are stated
 * as consequences and both keep the honest simulated / unsigned result.
 */

import { GuardAction } from "./guard-action";
import { formatUsdc } from "../../lib/chain/format";
import type { RestockPolicyView } from "../../lib/chain/types";

export function AgentBrake({ policy }: { policy: RestockPolicyView }) {
  const policyState = policy.revoked ? "Apagada por Carmen" : policy.active ? "Activa" : "Sin configurar";

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      <div className="proof-strip">
        <div>
          <span className="label">Política de Carmen</span>
          <span className="value" style={{ fontSize: "var(--step-1)" }}>
            {policyState}
          </span>
          <span className="tiny muted">
            {policy.sku} · tope diario {formatUsdc(policy.dailyCapBaseUnits)}
          </span>
        </div>
        <div>
          <span className="label">Pedidos abiertos del agente</span>
          <span className="value" style={{ fontSize: "var(--step-1)" }}>
            {policy.openOrders}
          </span>
          <span className="tiny muted">Reposición automática dentro de sus topes.</span>
        </div>
        <div>
          <span className="label">Freno global</span>
          <span
            className={policy.agentPaused ? "pill pill-alert" : "pill pill-ok"}
            style={{ marginTop: "var(--space-2)" }}
          >
            {policy.agentPaused ? "Agentes pausados" : "Agentes operando"}
          </span>
        </div>
      </div>

      <p className="tiny muted" style={{ margin: 0 }}>
        El freno global detiene a todos los agentes de reposición de la plataforma. Apagar la política
        de una persona es local a ella y lo puede hacer la propia Carmen.
      </p>

      <div className="row" style={{ gap: "var(--space-3)", alignItems: "flex-start" }}>
        <GuardAction
          action={{ type: "revoke-restock-policy" }}
          label="Apagar la política de Carmen"
          variant="ghost"
          disabled={policy.revoked}
          disabledReason="Carmen ya apagó su reposición automática."
          consequence="Se apaga la reposición automática de Carmen: no se hace ningún pedido nuevo. Lo que ya está en custodia no cambia."
        />
        <GuardAction
          action={{ type: "set-agents-paused", paused: true }}
          label="Pausar todos los agentes"
          variant="danger"
          disabled={policy.agentPaused}
          disabledReason="Los agentes ya están pausados."
          consequence="Se detienen todos los agentes de reposición de la plataforma. Carmen y sus pedidos en custodia no cambian; solo dejan de generarse pedidos nuevos."
        />
        <GuardAction
          action={{ type: "set-agents-paused", paused: false }}
          label="Reanudar agentes"
          variant="ghost"
          disabled={!policy.agentPaused}
          disabledReason="Los agentes ya están operando."
          consequence="Los agentes de reposición vuelven a evaluar las políticas activas y pueden crear pedidos nuevos dentro de sus topes."
        />
      </div>
    </div>
  );
}
