"use client";

/**
 * Event timeline — the money trail read backwards, one day at a time.
 *
 * Each row is a real disclosure button (`aria-expanded` + `aria-controls`), not a
 * hover card: a keyboard user gets the same provenance as a mouse user. Rows
 * carry their family on the rail so the eye can follow money, custody, sales and
 * risk without reading a single gloss.
 *
 * No layout animation: the facts block appears instantly and the chevron is the
 * only thing that moves.
 */

import { useId, useState } from "react";
import { formatCaracasTime, formatUsdc, formatUsdcExact, truncateRef } from "../../lib/chain/format";
import { explorerTxUrl } from "../../lib/chain/explorer";
import { eventGloss, ORIGIN_LABELS } from "../../lib/chain/event-labels";
import type { AuditEvent, ClusterInfo } from "../../lib/chain/types";
import { eventFamily, movesFunds, type DayGroup } from "../../lib/audit/telemetry";
import s from "./observatory.module.css";

type Props = {
  groups: DayGroup[];
  cluster: ClusterInfo;
};

type Fact = { label: string; value: string };

function factsFor(event: AuditEvent): Fact[] {
  const facts: Fact[] = [
    { label: "Origen", value: ORIGIN_LABELS[event.origin] },
    { label: "Actor", value: event.actorRef || "no informado" },
    { label: "Pact", value: event.pactRef ? `#${event.pactRef}` : "sin Pact asociado" },
    { label: "Pedido", value: event.poRef ?? "sin pedido asociado" },
  ];

  if (event.amountBaseUnits) {
    facts.push({
      label: "Monto exacto",
      value: `${formatUsdcExact(event.amountBaseUnits)} (base units ${event.amountBaseUnits})`,
    });
  } else if (movesFunds(event.event)) {
    facts.push({ label: "Monto exacto", value: "no informado por el evento" });
  }

  if (event.facts.byConfirmation !== undefined) {
    facts.push({
      label: "Liberado por confirmación",
      value: event.facts.byConfirmation ? "sí: lo confirmó quien pide" : "no: por vencimiento del plazo",
    });
  }
  if (event.facts.onTime !== undefined) {
    facts.push({ label: "Cierre del día", value: event.facts.onTime ? "a tiempo" : "fuera de plazo" });
  }
  if (event.facts.supplierBps !== undefined) {
    facts.push({
      label: "Reparto de la disputa",
      value:
        event.facts.supplierBps >= 10000
          ? "100 % al proveedor"
          : event.facts.supplierBps <= 0
            ? "100 % devuelto a quien pide"
            : `${event.facts.supplierBps} puntos base al proveedor`,
    });
  }
  if (event.facts.levelFrom !== undefined && event.facts.levelTo !== undefined) {
    facts.push({
      label: "Nivel",
      value: `${event.facts.levelFrom} → ${event.facts.levelTo}`,
    });
  }
  if (event.facts.eligible !== undefined) {
    facts.push({
      label: "Evaluación",
      value: event.facts.eligible ? "apta para mover el nivel" : "no apta para mover el nivel",
    });
  }
  if (event.borrowerRef) facts.push({ label: "Cuenta de quien pide", value: event.borrowerRef });
  if (event.supplierRef) facts.push({ label: "Cuenta del proveedor", value: event.supplierRef });

  return facts;
}

function EventRow({ event, cluster }: { event: AuditEvent; cluster: ClusterInfo }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const factsId = useId();
  const family = eventFamily(event.event);
  const facts = open ? factsFor(event) : [];

  async function copySignature() {
    if (!event.signatureRef) return;
    try {
      await navigator.clipboard.writeText(event.signatureRef);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <li className={s.event} data-family={family}>
      <button
        type="button"
        className={s.eventHead}
        aria-expanded={open}
        aria-controls={factsId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={s.eventTime}>{formatCaracasTime(event.atUnix)}</span>
        <span className={s.eventName}>
          <code>{event.event}</code>
          <span className={s.eventGloss}>{eventGloss(event.event)}</span>
        </span>
        <span
          className={s.eventAmount}
          data-missing={movesFunds(event.event) && !event.amountBaseUnits ? "true" : undefined}
        >
          {event.amountBaseUnits
            ? formatUsdc(event.amountBaseUnits)
            : movesFunds(event.event)
              ? "sin monto"
              : "—"}
        </span>
      </button>

      <div className={s.eventBody} id={factsId} hidden={!open}>
        <dl className={s.eventFacts}>
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd className={fact.label.startsWith("Cuenta") || fact.label === "Actor" ? "mono" : undefined}>
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className={s.eventActions}>
          {event.signatureRef ? (
            <>
              <a
                className="button ghost"
                href={explorerTxUrl(event.signatureRef, cluster.cluster, cluster.rpcUrl)}
                target="_blank"
                rel="noreferrer"
              >
                Abrir firma {truncateRef(event.signatureRef, 4, 4)}
              </a>
              <button type="button" className="ghost" onClick={copySignature}>
                {copied ? "Firma copiada" : "Copiar firma"}
              </button>
              <span aria-live="polite" className={s.copyHint}>
                {copied ? "copiada" : ""}
              </span>
            </>
          ) : (
            <span className="notice notice-alert tiny" style={{ margin: 0 }}>
              Este evento no trae referencia de firma: no se puede abrir en el explorador.
            </span>
          )}
          {event.pactRef ? (
            <a className="button ghost" href={`/pact/${event.pactRef}`}>
              Ver el Pact #{event.pactRef}
            </a>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function EventTimeline({ groups, cluster }: Props) {
  return (
    <ul className={s.timeline}>
      {groups.map((group) => (
        <li key={group.key} className={s.dayGroup}>
          <h4 className={s.dayHead}>{group.label}</h4>
          <ul className={s.eventList}>
            {group.events.map((event) => (
              <EventRow key={event.id} event={event} cluster={cluster} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
