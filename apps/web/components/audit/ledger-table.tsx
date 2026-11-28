"use client";

/**
 * Ledger table — the dense alternative to the timeline view.
 *
 * Same rows, same fields as spec 004 §7 item 6, but exact: amounts keep all six
 * decimals here because a table is what an auditor copies from. A funds event
 * without an amount says so instead of printing a zero.
 */

import { useState } from "react";
import { formatAmountMachine, formatCaracasDateTime, truncateRef } from "../../lib/chain/format";
import { explorerTxUrl } from "../../lib/chain/explorer";
import { eventGloss, ORIGIN_LABELS } from "../../lib/chain/event-labels";
import type { AuditEvent, ClusterInfo } from "../../lib/chain/types";
import { eventFamily, movesFunds } from "../../lib/audit/telemetry";

export function LedgerTable({ events, cluster }: { events: AuditEvent[]; cluster: ClusterInfo }) {
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(signature: string) {
    try {
      await navigator.clipboard.writeText(signature);
      setCopied(signature);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied(null);
    }
  }

  return (
    <>
      <div className="table-wrap">
        <table>
          <caption>
            Orden cronológico inverso · hora de America/Caracas · montos con los seis decimales del
            programa
          </caption>
          <thead>
            <tr>
              <th scope="col">Hora</th>
              <th scope="col">Evento</th>
              <th scope="col">Familia</th>
              <th scope="col">Origen</th>
              <th scope="col">Pact / pedido</th>
              <th className="num" scope="col">
                Monto
              </th>
              <th scope="col">Prueba</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td className="tiny">{formatCaracasDateTime(event.atUnix)}</td>
                <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                  <span className="mono">{event.event}</span>
                  <div className="tiny muted">{eventGloss(event.event)}</div>
                </th>
                <td className="tiny">{eventFamily(event.event)}</td>
                <td>
                  <span className={event.origin === "agente" ? "pill pill-agent" : "pill"}>
                    {ORIGIN_LABELS[event.origin]}
                  </span>
                </td>
                <td className="tiny">
                  {event.pactRef ? `Pact #${event.pactRef}` : "—"}
                  {event.poRef ? <div className="mono">{event.poRef}</div> : null}
                </td>
                <td className="num">
                  {event.amountBaseUnits ? (
                    <span className="mono">{formatAmountMachine(event.amountBaseUnits)}</span>
                  ) : movesFunds(event.event) ? (
                    <span className="pill pill-alert">sin monto</span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="tiny">
                  {event.signatureRef ? (
                    <>
                      <a
                        href={explorerTxUrl(event.signatureRef, cluster.cluster, cluster.rpcUrl)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        firma {truncateRef(event.signatureRef, 4, 4)}
                      </a>
                      <div>
                        <button
                          type="button"
                          className="ghost"
                          style={{ padding: "0 var(--space-2)", fontSize: "0.72rem", minHeight: 32 }}
                          onClick={() => copy(event.signatureRef)}
                        >
                          {copied === event.signatureRef ? "Copiada" : "Copiar firma"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <span className="pill pill-alert">sin firma</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span aria-live="polite" className="tiny muted">
        {copied ? "Firma copiada al portapapeles." : ""}
      </span>
    </>
  );
}
