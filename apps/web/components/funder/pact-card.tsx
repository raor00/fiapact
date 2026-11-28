"use client";

/**
 * Funder Pact card — one named Pact, priced and traced.
 *
 * The order of information is the order of a funding decision: who asks, what is
 * bought, who gets paid, what happens to your money if nothing arrives, and only
 * then the button. The escrow trace is static text on purpose: it describes the
 * program's rules, not this Pact's progress (that lives on `/pact/[pactId]`).
 *
 * All values arrive as plain serializable props; nothing here reads the fixture.
 */

import Link from "next/link";
import { FundPactSheet } from "../dynamic/fund-pact-sheet";
import { PactStatePill } from "../state-pills";
import { formatUsdc } from "../../lib/chain/format";
import type { PactState } from "../../lib/chain/types";
import s from "../audit/observatory.module.css";

export type FunderCardData = {
  pactRef: string;
  state: PactState;
  borrowerLabel: string;
  level: number;
  sku: string;
  itemTitle: string;
  qty: number;
  unitPriceBaseUnits: string;
  amountBaseUnits: string;
  limitBaseUnits: string;
  supplierLabel: string;
  supplierKyb: boolean;
  supplierStatus: string;
  supplierReleased: number;
  supplierRefundedNotShipped: number;
  listingExplorerHref: string | null;
};

export function PactCard({ pact }: { pact: FunderCardData }) {
  return (
    <article className={s.pactCard} aria-labelledby={`pact-${pact.pactRef}`}>
      <div className={s.cardTop}>
        <h2 className={s.cardTitle} id={`pact-${pact.pactRef}`}>
          <Link href={`/pact/${pact.pactRef}`}>Pact #{pact.pactRef}</Link>
        </h2>
        <PactStatePill state={pact.state} />
      </div>

      <p className={s.pactRowMeta} style={{ margin: 0 }}>
        {pact.borrowerLabel} · negocio verificado · nivel {pact.level} · tope{" "}
        {formatUsdc(pact.limitBaseUnits)}
      </p>

      <div className={s.lineItem}>
        <span>
          <span className={s.lineSku}>{pact.sku}</span>
          <br />
          <span className="tiny muted">
            {pact.itemTitle} · {pact.qty} × {formatUsdc(pact.unitPriceBaseUnits)}
          </span>
        </span>
        <span className={s.lineAmount}>{formatUsdc(pact.amountBaseUnits)}</span>
      </div>

      <dl className="kv" style={{ margin: 0 }}>
        <dt>Se paga a</dt>
        <dd>
          {pact.supplierLabel}{" "}
          {pact.supplierKyb ? (
            <span className="pill pill-ok">KYB verificado</span>
          ) : (
            <span className="pill pill-warn">{pact.supplierStatus}</span>
          )}
          <div className="tiny muted">
            {pact.supplierReleased} entrega(s) liberada(s) ·{" "}
            {pact.supplierRefundedNotShipped} reembolso(s) por no envío
          </div>
        </dd>
        <dt>Cuenta de la publicación</dt>
        <dd className="tiny">
          {pact.listingExplorerHref ? (
            <a href={pact.listingExplorerHref} target="_blank" rel="noreferrer">
              Abrir en el explorador
            </a>
          ) : (
            "Sin cuenta todavía: el Pact aún no tiene publicación en cadena"
          )}
        </dd>
      </dl>

      <ol className={s.escrowTrace} aria-label="Qué pasa con tu dinero">
        <li className={s.escrowStep}>
          <span>
            <b>Fondeas</b> el monto exacto de la línea, no una bolsa común.
          </span>
        </li>
        <li className={s.escrowStep}>
          <span>
            <b>Custodia del programa</b>: el dinero queda retenido, dirigido a este pedido.
          </span>
        </li>
        <li className={s.escrowStep}>
          <span>
            <b>{pact.borrowerLabel} confirma</b> que la mercancía llegó como se pidió.
          </span>
        </li>
        <li className={s.escrowStep}>
          <span>
            <b>Se paga al proveedor</b> y la devolución entra con cada venta.
          </span>
        </li>
      </ol>

      <div className={s.riskBlock}>
        <strong>Si algo falla</strong>
        <ul className={s.riskList}>
          <li>Sin despacho dentro del plazo: el pedido vence y el dinero vuelve a ti.</li>
          <li>Mercancía distinta o incompleta: el oficial resuelve la disputa, todo a un lado o al otro.</li>
          <li>Ningún Pact se mezcla con otro: cada comercio responde por el suyo.</li>
        </ul>
      </div>

      <FundPactSheet
        pactRef={pact.pactRef}
        borrowerLabel={pact.borrowerLabel}
        level={pact.level}
        supplierLabel={pact.supplierLabel}
        supplierKyb={pact.supplierKyb}
        sku={pact.sku}
        itemTitle={pact.itemTitle}
        qty={pact.qty}
        unitPriceBaseUnits={pact.unitPriceBaseUnits}
        amountBaseUnits={pact.amountBaseUnits}
      />
      <p className="tiny muted" style={{ margin: 0 }}>
        <Link href={`/pact/${pact.pactRef}`}>Ver el detalle y el rastro del dinero</Link>
      </p>
    </article>
  );
}
