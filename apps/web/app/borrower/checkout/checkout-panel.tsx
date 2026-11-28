"use client";

/**
 * /borrower/checkout — charge a sale (spec 004 §3.1 B4, §4.1 step 5).
 *
 * Tab A: QR charge. The customer "scan" is a screen simulation, explicitly
 * labelled. Tab B: declared Pago Móvil / cash sale that the daily close settles.
 */

import { useRef, useState } from "react";
import { ActionButton } from "../../../components/action-button";
import { formatUsdc } from "../../../lib/chain/format";
import type { Listing } from "../../../lib/chain/types";

type Props = {
  listings: Listing[];
  outstandingBaseUnits: string;
  repaidBaseUnits: string;
  onHandQty: number;
  pactRef: string;
};

type Mode = "qr" | "movil";

export function CheckoutPanel({
  listings,
  outstandingBaseUnits,
  repaidBaseUnits,
  onHandQty,
  pactRef,
}: Props) {
  const [mode, setMode] = useState<Mode>("qr");
  const sellable = listings.filter((listing) => listing.category !== "Cursos");
  const [sku, setSku] = useState(sellable[0]?.sku ?? "");
  const [qty, setQty] = useState(1);
  const [scanned, setScanned] = useState(false);
  const [declaredQty, setDeclaredQty] = useState(1);
  const [tagged, setTagged] = useState(true);
  const tabQr = useRef<HTMLButtonElement | null>(null);
  const tabMovil = useRef<HTMLButtonElement | null>(null);

  const MODES: Mode[] = ["qr", "movil"];
  function moveTab(delta: number) {
    const next = MODES[(MODES.indexOf(mode) + delta + MODES.length) % MODES.length];
    setMode(next);
    (next === "qr" ? tabQr : tabMovil).current?.focus();
  }

  const listing = sellable.find((item) => item.sku === sku) ?? sellable[0];
  const grossBaseUnits = listing ? String(BigInt(listing.unitPriceBaseUnits) * BigInt(qty)) : "0";

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="grid grid-3">
        <div className="stat">
          <span className="label">Te queda por devolver</span>
          <span className="value">{formatUsdc(outstandingBaseUnits)}</span>
        </div>
        <div className="stat">
          <span className="label">Ya devolviste</span>
          <span className="value">{formatUsdc(repaidBaseUnits)}</span>
        </div>
        <div className="stat">
          <span className="label">Unidades en el estante</span>
          <span className="value">{onHandQty}</span>
        </div>
      </div>

      <section className="card" aria-labelledby="cobrar">
        <div className="card-head">
          <h2 id="cobrar">Cobrar una venta</h2>
          <span className="pill">Pact #{pactRef}</span>
        </div>

        <div className="tabs" role="tablist" aria-label="Forma de cobro">
          <button
            ref={tabQr}
            type="button"
            role="tab"
            id="tab-qr"
            aria-selected={mode === "qr"}
            aria-controls="panel-qr"
            tabIndex={mode === "qr" ? 0 : -1}
            onClick={() => setMode("qr")}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                moveTab(1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveTab(-1);
              }
            }}
          >
            Cobro con QR
          </button>
          <button
            ref={tabMovil}
            type="button"
            role="tab"
            id="tab-movil"
            aria-selected={mode === "movil"}
            aria-controls="panel-movil"
            tabIndex={mode === "movil" ? 0 : -1}
            onClick={() => setMode("movil")}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                moveTab(1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveTab(-1);
              }
            }}
          >
            Pago Móvil o efectivo
          </button>
        </div>

        {mode === "qr" ? (
          <div role="tabpanel" id="panel-qr" aria-labelledby="tab-qr" className="stack">
            <p className="tiny muted">
              El cliente escanea tu código, paga desde su teléfono y una parte de esa venta se abona
              a tu Pact en el mismo momento.
            </p>

            <div className="field-inline">
              <div className="field">
                <label className="label" htmlFor="sku-qr">
                  Qué vendiste
                </label>
                <select id="sku-qr" value={sku} onChange={(event) => setSku(event.target.value)}>
                  {sellable.map((item) => (
                    <option key={item.sku} value={item.sku}>
                      {item.title} · {formatUsdc(item.unitPriceBaseUnits)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="qty-qr">
                  Cuántas unidades
                </label>
                <input
                  id="qty-qr"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={onHandQty > 0 ? onHandQty : 1}
                  value={qty}
                  onChange={(event) => {
                    const next = Number.parseInt(event.target.value, 10);
                    setQty(Number.isFinite(next) && next > 0 ? next : 1);
                    setScanned(false);
                  }}
                />
              </div>
              <div className="field">
                <span className="label">Total de la venta</span>
                <span className="value">{formatUsdc(grossBaseUnits)}</span>
              </div>
            </div>

            {qty > onHandQty ? (
              <p className="notice notice-alert">
                No tienes tantas unidades en el estante ({onHandQty}). El exceso quedará marcado
                como sobrevendido y no cuenta para la reposición automática.
              </p>
            ) : null}

            {!scanned ? (
              <button type="button" className="ghost" onClick={() => setScanned(true)}>
                Simular escaneo del cliente
              </button>
            ) : (
              <p className="notice notice-ok">
                Cliente simulado: pagó {formatUsdc(grossBaseUnits)}. Nada de esto es dinero real.
              </p>
            )}

            <ActionButton
              audience="borrower"
              action={{ type: "record-sku-sale", sku: listing?.sku ?? sku, qty }}
              disabled={!scanned}
              disabledReason="Primero simula el escaneo del cliente."
            >
              Cobrar y abonar a mi Pact
            </ActionButton>
          </div>
        ) : (
          <div role="tabpanel" id="panel-movil" aria-labelledby="tab-movil" className="stack">
            <p className="tiny muted">
              Si cobraste por Pago Móvil o efectivo, anótalo aquí. Esa parte se abona en el cierre del
              día.
            </p>

            <div className="field-inline">
              <div className="field">
                <label className="label" htmlFor="qty-movil">
                  Cuántas unidades vendiste
                </label>
                <input
                  id="qty-movil"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={declaredQty}
                  onChange={(event) => {
                    const next = Number.parseInt(event.target.value, 10);
                    setDeclaredQty(Number.isFinite(next) && next > 0 ? next : 1);
                  }}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="sku-tag">
                  ¿Quieres marcar el producto?
                </label>
                <select
                  id="sku-tag"
                  value={tagged ? sku : ""}
                  onChange={(event) => {
                    setTagged(event.target.value !== "");
                    if (event.target.value) setSku(event.target.value);
                  }}
                >
                  <option value="">Sin producto marcado</option>
                  {sellable.map((item) => (
                    <option key={item.sku} value={item.sku}>
                      {item.sku}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="notice notice-warn">
              Estas ventas no cuentan como ventas verificadas para la reposición automática. Solo
              cuentan las que entran por QR.
            </p>

            <ActionButton
              audience="borrower"
              action={{ type: "record-offchain-sale", qty: declaredQty, sku: tagged ? sku : null }}
            >
              Anotar esta venta
            </ActionButton>
          </div>
        )}

        <div className="disclosure">
          Montos en dólares digitales de prueba. El cliente de esta demostración es un actor
          ficticio.
        </div>
      </section>
    </div>
  );
}
