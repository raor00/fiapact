"use client";

/**
 * Terms confirmation for /officer (spec 004 §4.5 step 1).
 *
 * A catalog Pact only lists when it has its linked purchase order; the row says
 * so before the officer commits, and the action stays disabled when the order is
 * missing instead of letting the program reject it silently.
 */

import { GuardAction } from "./guard-action";
import { formatUsdc } from "../../lib/chain/format";
import type { PactSummary } from "../../lib/chain/types";

export function ConfirmTerms({ drafts }: { drafts: PactSummary[] }) {
  if (drafts.length === 0) {
    return (
      <p className="muted" style={{ margin: 0 }}>
        No hay Pacts en borrador. Cuando alguien pida contra el catálogo, el Pact llega acá para
        revisión humana antes de listarse.
      </p>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-3)" }}>
      {drafts.map((pact) => {
        const hasOrder = pact.orderState !== null;
        return (
          <div
            key={pact.pactRef}
            className="card"
            style={{ background: "var(--bg-elevated)", padding: "var(--space-4)" }}
          >
            <div className="card-head">
              <h3 style={{ margin: 0 }}>
                Pact <span className="mono">#{pact.pactRef}</span> · {pact.borrowerLabel}
              </h3>
              <span className="pill">Nivel {pact.level}</span>
            </div>

            <dl className="kv">
              <dt>Línea</dt>
              <dd>
                <span className="mono">{pact.sku}</span> · {pact.qty} u. ×{" "}
                {formatUsdc(pact.unitPriceBaseUnits)}
              </dd>
              <dt>Monto</dt>
              <dd>{formatUsdc(pact.amountBaseUnits)}</dd>
              <dt>Propósito</dt>
              <dd>{pact.purposeKind === "CatalogOrder" ? "Pedido de catálogo" : pact.purposeKind}</dd>
              <dt>Pedido vinculado</dt>
              <dd>
                {hasOrder ? `Sí · ${pact.orderState}` : "No"}
                {!hasOrder ? (
                  <span className="tiny muted" style={{ display: "block" }}>
                    Sin pedido vinculado, el programa rechaza la confirmación.
                  </span>
                ) : null}
              </dd>
            </dl>

            <div style={{ marginTop: "var(--space-3)" }}>
              <GuardAction
                action={{ type: "confirm-terms", pactRef: pact.pactRef }}
                label="Revisar términos"
                reviewLabel="Confirmar términos"
                disabled={!hasOrder}
                disabledReason="Este Pact todavía no tiene pedido vinculado."
                consequence={
                  <>
                    El Pact <span className="mono">#{pact.pactRef}</span> pasa de borrador a{" "}
                    <strong>listado</strong> y queda visible para que un fondeador lo fondee. No mueve
                    dinero todavía.
                  </>
                }
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
