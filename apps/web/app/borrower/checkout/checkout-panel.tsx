"use client";

/**
 * /borrower/checkout — charge a sale (spec 004 §3.1 B4, §4.1 step 5).
 *
 * Three tabs, all of them inside Fiapact:
 *
 *  - A: QR charge. The customer "scan" is a screen simulation, explicitly
 *    labelled, and the code is drawn from the sale itself so it is obviously a
 *    demo, not something to point a real phone at.
 *  - B: declared Pago Móvil / cash sale that the daily close settles.
 *  - C: the primary Coco rail (spec 008 §4.1) — a Pago Móvil charge taken here,
 *    in this screen, as a labelled pilot simulation. There is no redirect and no
 *    second product surface: the receipt opens below the button.
 */

import { useEffect, useRef, useState } from "react";
import styles from "../../../components/borrower/borrower.module.css";
import layout from "./checkout.module.css";
import { CocoCheckoutEmbed } from "../../../components/coco/checkout-embed";
import { Meter, Panel, QuantityStepper, ValueSwap } from "../../../components/borrower/ui";
import { ActionButton } from "../../../components/action-button";
import { amountAsRatio, formatUsdc } from "../../../lib/chain/format";
import type { Listing } from "../../../lib/chain/types";

type Props = {
  listings: Listing[];
  outstandingBaseUnits: string;
  repaidBaseUnits: string;
  onHandQty: number;
  pactRef: string;
  /** America/Caracas business date (yyyymmdd), resolved on the server. */
  caracasDate: string;
  /** Spec 015 Step 7 lands here with `?tab=coco`: the pilot rail opens selected. */
  initialMode?: CheckoutMode;
};

export type CheckoutMode = "qr" | "movil" | "coco";

type Mode = CheckoutMode;

const MODES: Mode[] = ["qr", "movil", "coco"];

/**
 * Tab order and labels, so the tablist and the panels cannot drift apart.
 *
 * The panel remounts per mode, so an unselected tab must not advertise an
 * `aria-controls` target that does not exist: only the selected tab names the
 * panel it actually controls.
 */
const TABS: readonly { mode: Mode; label: string }[] = [
  { mode: "qr", label: "Cobro con QR" },
  { mode: "movil", label: "Pago Móvil o efectivo" },
  { mode: "coco", label: "Pago Móvil vía Coco" },
];

/**
 * An 11x11 plate that reads as a code without pretending to be a scannable QR:
 * three finder squares plus a pattern derived from the sale being simulated.
 */
function qrCells(seed: string): boolean[] {
  const cells: boolean[] = [];
  let h = 2166136261;
  for (let index = 0; index < 121; index += 1) {
    h ^= seed.charCodeAt(index % Math.max(1, seed.length)) + index;
    h = Math.imul(h, 16777619) >>> 0;
    cells.push((h & 0x800) !== 0 || (h & 0x40) !== 0);
  }
  for (const corner of [
    [0, 0],
    [0, 8],
    [8, 0],
  ]) {
    const [rowStart, colStart] = corner;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        cells[(rowStart + row) * 11 + (colStart + col)] = true;
      }
    }
  }
  return cells;
}

export function CheckoutPanel({
  listings,
  outstandingBaseUnits,
  repaidBaseUnits,
  onHandQty,
  pactRef,
  caracasDate,
  initialMode = "qr",
}: Props) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const sellable = listings.filter((listing) => listing.category !== "Cursos");
  const [sku, setSku] = useState(sellable[0]?.sku ?? "");
  const [qty, setQty] = useState(1);
  const [scanned, setScanned] = useState(false);
  const [declaredQty, setDeclaredQty] = useState(1);
  const [tagged, setTagged] = useState(true);
  const tabQr = useRef<HTMLButtonElement | null>(null);
  const tabMovil = useRef<HTMLButtonElement | null>(null);
  const tabCoco = useRef<HTMLButtonElement | null>(null);

  // Spec 015 Step 7: `/borrower/checkout?guided=1` -> `?tab=coco` can be a soft
  // navigation that does not remount this panel, so the server-resolved tab is
  // followed instead of only seeding `useState`. A manual tab choice is kept
  // because this only runs when the prop itself changes.
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const tabRefs: Record<Mode, React.RefObject<HTMLButtonElement | null>> = {
    qr: tabQr,
    movil: tabMovil,
    coco: tabCoco,
  };

  function focusTab(next: Mode) {
    setMode(next);
    tabRefs[next].current?.focus();
  }

  function moveTab(delta: number) {
    focusTab(MODES[(MODES.indexOf(mode) + delta + MODES.length) % MODES.length]);
  }

  const listing = sellable.find((item) => item.sku === sku) ?? sellable[0];
  const grossBaseUnits = listing ? String(BigInt(listing.unitPriceBaseUnits) * BigInt(qty)) : "0";

  const totalDebt = BigInt(outstandingBaseUnits) + BigInt(repaidBaseUnits);
  const repaidRatio = amountAsRatio(repaidBaseUnits, String(totalDebt));
  const overStock = qty > onHandQty;
  const cells = qrCells(`${pactRef}-${sku}-${qty}`);

  return (
    <div className={layout.deck}>
      <section className={`card ${styles.enter}`} aria-labelledby="cobrar-resumen">
        <div className="card-head">
          <h2 id="cobrar-resumen">Cómo va tu devolución</h2>
          <span className="pill">Pact #{pactRef}</span>
        </div>

        <Meter
          value={repaidRatio}
          tone={repaidRatio >= 1 ? "ok" : "signal"}
          label="Cuánto llevas devuelto de tu Pact"
          meta={`Devuelto ${formatUsdc(repaidBaseUnits)}`}
          hint={`Falta ${formatUsdc(outstandingBaseUnits)}`}
        />

        <div className={`grid grid-3 ${layout.stats}`} style={{ marginTop: "var(--space-4)" }}>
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
      </section>

      <section className="card" aria-labelledby="cobrar">
        <div className="card-head">
          <h2 id="cobrar">Cobrar una venta</h2>
          <span className="pill">Una parte abona sola tu Pact</span>
        </div>

        <div
          className={`tabs ${layout.tabsRow}`}
          role="tablist"
          aria-label="Forma de cobro"
        >
          {TABS.map((tab) => (
            <button
              key={tab.mode}
              ref={tabRefs[tab.mode]}
              type="button"
              role="tab"
              id={`tab-${tab.mode}`}
              className={styles.tabButton}
              aria-selected={mode === tab.mode}
              aria-controls={mode === tab.mode ? `panel-${tab.mode}` : undefined}
              tabIndex={mode === tab.mode ? 0 : -1}
              onClick={() => setMode(tab.mode)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  moveTab(1);
                } else if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  moveTab(-1);
                } else if (event.key === "Home") {
                  event.preventDefault();
                  focusTab(MODES[0]);
                } else if (event.key === "End") {
                  event.preventDefault();
                  focusTab(MODES[MODES.length - 1]);
                }
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Panel
          activeKey={mode}
          id={`panel-${mode}`}
          labelledBy={`tab-${mode}`}
          className="stack"
        >
          {mode === "qr" ? (
            <>
              <p className="tiny muted" style={{ margin: 0 }}>
                El cliente escanea tu código, paga desde su teléfono y una parte de esa venta se
                abona a tu Pact en el mismo momento.
              </p>

              <div className="field-inline">
                <div className="field">
                  <label className="label" htmlFor="sku-qr">
                    Qué vendiste
                  </label>
                  <select
                    id="sku-qr"
                    value={sku}
                    onChange={(event) => {
                      setSku(event.target.value);
                      setScanned(false);
                    }}
                  >
                    {sellable.map((item) => (
                      <option key={item.sku} value={item.sku}>
                        {item.title} · {formatUsdc(item.unitPriceBaseUnits)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <span className="label">Cuántas unidades</span>
                  <QuantityStepper
                    id="qty-qr"
                    value={qty}
                    onChange={(next) => {
                      setQty(next);
                      setScanned(false);
                    }}
                    min={1}
                    max={onHandQty > 0 ? onHandQty : 1}
                    unitLabel={`${listing?.itemNoun ?? "unidades"} de ${listing?.title ?? "este producto"}`}
                    inputLabel={`Cuántas ${listing?.itemNoun ?? "unidades"} vendiste`}
                  />
                </div>
                <div className="field">
                  <span className="label">Total de la venta</span>
                  <span className="value">
                    <ValueSwap value={grossBaseUnits}>{formatUsdc(grossBaseUnits)}</ValueSwap>
                  </span>
                </div>
              </div>

              {overStock ? (
                <p className="notice notice-alert">
                  No tienes tantas unidades en el estante ({onHandQty}). El exceso quedará marcado
                  como sobrevendido y no cuenta para la reposición automática.
                </p>
              ) : null}

              <div className={styles.scanStage}>
                {scanned ? (
                  <>
                    <div className={styles.scanReady}>
                      <span style={{ fontSize: "var(--step-2)", lineHeight: 1 }}>✓</span>
                      <span>Pago en piloto</span>
                      <span style={{ fontSize: "var(--step--1)", fontWeight: 400 }}>
                        {formatUsdc(grossBaseUnits)}
                      </span>
                    </div>
                    <p className={styles.scanCaption}>
                      Cliente del piloto: pagó {formatUsdc(grossBaseUnits)}. Nada de esto es dinero
                      real.
                    </p>
                    <button type="button" className="ghost" onClick={() => setScanned(false)}>
                      Deshacer la vista previa
                    </button>
                  </>
                ) : (
                  <>
                    <div className={styles.qrFrame} aria-hidden="true">
                      {cells.map((on, index) => (
                        <span key={index} className={styles.qrCell} data-on={on ? "true" : undefined} />
                      ))}
                      <span className={styles.scanLine} />
                    </div>
                    <p className={styles.scanCaption}>
                      Vista previa de pantalla: este código no cobra nada de verdad.
                    </p>
                    <button type="button" className="ghost" onClick={() => setScanned(true)}>
                      Simular escaneo del cliente
                    </button>
                  </>
                )}
              </div>

              <ActionButton
                audience="borrower"
                action={{ type: "record-sku-sale", sku: listing?.sku ?? sku, qty }}
                disabled={!scanned || overStock || qty <= 0}
                disabledReason={
                  scanned
                    ? "Revisa la cantidad: es más de lo que tienes en el estante."
                    : "Primero simula el escaneo del cliente."
                }
              >
                Cobrar y abonar a mi Pact
              </ActionButton>
            </>
          ) : mode === "movil" ? (
            <>
              <p className="tiny muted" style={{ margin: 0 }}>
                Si cobraste por Pago Móvil o efectivo, anótalo aquí. Esa parte se abona en el cierre
                del día.
              </p>

              <div className="field-inline">
                <div className="field">
                  <span className="label">Cuántas unidades vendiste</span>
                  <QuantityStepper
                    id="qty-movil"
                    value={declaredQty}
                    onChange={setDeclaredQty}
                    min={1}
                    unitLabel="unidades vendidas"
                    inputLabel="Cuántas unidades vendiste fuera del QR"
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
                        {item.title} · {item.sku}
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
            </>
          ) : (
            <>
              <p className="tiny muted" style={{ margin: 0 }}>
                Cobra esta venta por Pago Móvil aquí mismo, sin salir de Fiapact. En el piloto es una
                demostración: ninguna confirmación es definitiva y no se mueven bolívares reales.
              </p>

              <CocoCheckoutEmbed
                sku={listing?.sku ?? sku}
                title={listing?.title ?? "este producto"}
                qty={qty}
                amountUsdBaseUnits={grossBaseUnits}
                pactRef={pactRef}
                outstandingBaseUnits={outstandingBaseUnits}
                caracasDate={caracasDate}
              />

              <p className="notice notice-warn">
                El cobro real está apagado en este piloto y el pago al proveedor sigue bloqueado.
                Esta pantalla sirve para revisar el flujo completo.
              </p>
            </>
          )}
        </Panel>

        <div className="disclosure">
          Montos en dólares digitales de prueba. El cliente de esta demostración es un actor
          ficticio.
        </div>
      </section>
    </div>
  );
}
