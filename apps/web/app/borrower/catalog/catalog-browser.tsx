"use client";

/**
 * /borrower/catalog — "Comprar para vender" inside the verified supplier
 * catalog (spec 004 §3.1 B2, §4.1 steps 1-2).
 *
 * One SKU per order in the MVP. The proposal card explains, in plain Spanish,
 * that the money goes straight to the supplier and waits in program custody
 * until the borrower confirms. No technical vocabulary appears here.
 */

import { useMemo, useState } from "react";
import { ActionButton } from "../../../components/action-button";
import { CUSTODY, TEST_CURRENCY, proposalText } from "../../../lib/borrower-copy";
import { formatUsdc } from "../../../lib/chain/format";
import type { CatalogCategory, Listing } from "../../../lib/chain/types";

type Props = {
  listings: Listing[];
  limitBaseUnits: string;
  categories: CatalogCategory[];
};

const DEFAULT_QTY: Record<string, number> = {
  "lst-aurora-cases-v1": 40,
};

export function CatalogBrowser({ listings, limitBaseUnits, categories }: Props) {
  const [category, setCategory] = useState<CatalogCategory | "todos">("todos");
  const [selectedRef, setSelectedRef] = useState<string>(
    listings.find((listing) => listing.supplierVerified)?.listingRef ?? listings[0].listingRef,
  );
  const [qty, setQty] = useState<number>(
    DEFAULT_QTY[listings[0]?.listingRef] ?? listings[0]?.minOrderQty ?? 1,
  );

  const visible = useMemo(
    () => (category === "todos" ? listings : listings.filter((item) => item.category === category)),
    [category, listings],
  );

  const selected = listings.find((item) => item.listingRef === selectedRef) ?? listings[0];
  const totalBaseUnits = String(BigInt(selected.unitPriceBaseUnits) * BigInt(qty));
  const overLimit = BigInt(totalBaseUnits) > BigInt(limitBaseUnits);
  const belowMin = qty < selected.minOrderQty;
  const overStock = qty > selected.qtyAvailable;
  const screenOnly = selected.category === "Cursos";

  function select(listing: Listing) {
    setSelectedRef(listing.listingRef);
    setQty(DEFAULT_QTY[listing.listingRef] ?? listing.minOrderQty);
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="card" aria-labelledby="filtro">
        <div className="card-head">
          <h2 id="filtro">¿Qué necesitas?</h2>
          <span className="pill">Catálogo de prueba</span>
        </div>
        <div className="row" role="group" aria-labelledby="filtro">
          <button
            type="button"
            className={category === "todos" ? undefined : "ghost"}
            aria-pressed={category === "todos"}
            onClick={() => setCategory("todos")}
          >
            Todo
          </button>
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={category === item ? undefined : "ghost"}
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="proveedores">
        <h2 id="proveedores">Proveedores disponibles</h2>
        <div className="grid grid-2">
          {visible.map((listing) => {
            const isSelected = listing.listingRef === selected.listingRef;
            return (
              <article
                className="card"
                key={listing.listingRef}
                aria-current={isSelected ? "true" : undefined}
                style={isSelected ? { borderColor: "var(--ink)" } : undefined}
              >
                <div className="card-head">
                  <h3 style={{ margin: 0 }}>{listing.title}</h3>
                  {listing.supplierVerified ? (
                    <span className="pill pill-ok">Proveedor verificado</span>
                  ) : (
                    <span className="pill pill-warn">Sin verificar</span>
                  )}
                </div>
                <dl className="kv">
                  <dt>Proveedor</dt>
                  <dd>{listing.supplierLabel}</dd>
                  <dt>Código</dt>
                  <dd>{listing.sku}</dd>
                  <dt>Precio por unidad</dt>
                  <dd>{formatUsdc(listing.unitPriceBaseUnits)}</dd>
                  <dt>Disponible</dt>
                  <dd>{listing.qtyAvailable} unidades</dd>
                  <dt>Mínimo por pedido</dt>
                  <dd>{listing.minOrderQty} unidades</dd>
                </dl>
                {listing.category === "Cursos" ? (
                  <p className="notice notice-accent tiny">
                    Solo pantalla · hoja de ruta. Este curso se muestra como ejemplo y no está
                    activo en el piloto.
                  </p>
                ) : (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => select(listing)}
                    aria-pressed={isSelected}
                  >
                    {isSelected ? "Elegido" : "Elegir este producto"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="card" aria-labelledby="propuesta">
        <div className="card-head">
          <h2 id="propuesta">Tu pedido</h2>
          <span className="pill">Sin intereses escondidos</span>
        </div>

        <div className="field-inline" style={{ marginBottom: "var(--space-4)" }}>
          <div className="field">
            <label className="label" htmlFor="qty">
              Cuántas unidades
            </label>
            <input
              id="qty"
              type="number"
              inputMode="numeric"
              min={selected.minOrderQty}
              max={selected.qtyAvailable}
              step={1}
              value={qty}
              disabled={screenOnly}
              onChange={(event) => {
                const next = Number.parseInt(event.target.value, 10);
                setQty(Number.isFinite(next) ? next : selected.minOrderQty);
              }}
            />
          </div>
          <div className="field">
            <span className="label">Producto elegido</span>
            <span className="value">{selected.title}</span>
          </div>
          <div className="field">
            <span className="label">Total del pedido</span>
            <span className="value">{formatUsdc(totalBaseUnits)}</span>
          </div>
        </div>

        <p className="notice">
          {proposalText(qty, selected.supplierLabel)}{" "}
          <span className="tiny muted">({CUSTODY})</span>
        </p>

        {overLimit ? (
          <p className="notice notice-alert">
            Este pedido pasa tu tope de {formatUsdc(limitBaseUnits)} por Pact. Baja la cantidad o
            pide un Pact más pequeño.
          </p>
        ) : null}
        {belowMin ? (
          <p className="notice notice-warn">
            El mínimo de este proveedor es {selected.minOrderQty} unidades.
          </p>
        ) : null}
        {overStock ? (
          <p className="notice notice-warn">
            El proveedor solo tiene {selected.qtyAvailable} unidades disponibles hoy.
          </p>
        ) : null}
        {screenOnly ? (
          <p className="notice notice-accent">
            Demostración visual · no activo en piloto. El curso de Andreína se muestra solo en
            pantalla.
          </p>
        ) : null}

        {screenOnly ? (
          <button type="button" disabled>
            Solicitar este pedido
          </button>
        ) : (
          <ActionButton
            audience="borrower"
            action={{ type: "request-catalog-order", sku: selected.sku, qty }}
            disabled={overLimit || belowMin || overStock || qty <= 0}
            disabledReason="Revisa la cantidad y el tope antes de pedir."
          >
            Solicitar este pedido
          </ActionButton>
        )}

        <div className="disclosure">
          Los montos de esta pantalla son {TEST_CURRENCY}; no es dinero real. Distribuidora Aurora es
          un proveedor ficticio del piloto.
        </div>
      </section>
    </div>
  );
}
