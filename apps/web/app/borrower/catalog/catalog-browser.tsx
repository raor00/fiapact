"use client";

/**
 * /borrower/catalog — "Comprar para vender" inside the verified supplier
 * catalog (spec 004 §3.1 B2, §4.1 steps 1-2).
 *
 * One SKU per order in the MVP. The marketplace cards carry a product plate, the
 * supplier badge, the price and the stock; the order panel explains, in plain
 * Spanish, that the money goes straight to the supplier and waits in program
 * custody until the borrower confirms. Choosing a product on a phone scrolls to
 * the order panel, because that is where the decision actually happens.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import styles from "../../../components/borrower/borrower.module.css";
import { Meter, QuantityStepper, ValueSwap } from "../../../components/borrower/ui";
import { ActionButton } from "../../../components/action-button";
import { CustodyExplainer } from "../../../components/dynamic/custody-explainer";
import { TEST_CURRENCY, proposalText } from "../../../lib/borrower-copy";
import { amountAsRatio, formatUsdc } from "../../../lib/chain/format";
import type { CatalogCategory, Listing } from "../../../lib/chain/types";

type Props = {
  listings: Listing[];
  limitBaseUnits: string;
  categories: CatalogCategory[];
};

const DEFAULT_QTY: Record<string, number> = {
  "lst-aurora-cases-v1": 40,
};

function initialsOf(sku: string): string {
  return sku
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 3))
    .join(" ")
    .toUpperCase();
}

export function CatalogBrowser({ listings, limitBaseUnits, categories }: Props) {
  const [category, setCategory] = useState<CatalogCategory | "todos">("todos");
  const initialListing = listings.find((listing) => listing.supplierVerified) ?? listings[0];
  const [selectedRef, setSelectedRef] = useState<string>(initialListing?.listingRef ?? "");
  const [qty, setQty] = useState<number>(
    DEFAULT_QTY[initialListing?.listingRef ?? ""] ?? initialListing?.minOrderQty ?? 1,
  );
  const orderPanel = useRef<HTMLElement | null>(null);

  const countFor = useCallback(
    (target: CatalogCategory | "todos") =>
      target === "todos"
        ? listings.length
        : listings.filter((item) => item.category === target).length,
    [listings],
  );

  const visible = useMemo(
    () => (category === "todos" ? listings : listings.filter((item) => item.category === category)),
    [category, listings],
  );

  const selected = listings.find((item) => item.listingRef === selectedRef) ?? listings[0];

  const limit = BigInt(limitBaseUnits || "0");
  const totalBaseUnits = selected
    ? String(BigInt(selected.unitPriceBaseUnits) * BigInt(Math.max(0, qty)))
    : "0";
  const overLimit = BigInt(totalBaseUnits) > limit;
  const belowMin = selected ? qty < selected.minOrderQty : true;
  const overStock = selected ? qty > selected.qtyAvailable : true;
  const screenOnly = selected?.category === "Cursos";
  const limitRatio = amountAsRatio(totalBaseUnits, limitBaseUnits);
  const limitTone = overLimit ? "alert" : limitRatio >= 0.8 ? "warn" : "signal";

  const affordableQty = selected
    ? Number(
        (limit / (BigInt(selected.unitPriceBaseUnits) || 1n)) > 0n
          ? limit / BigInt(selected.unitPriceBaseUnits)
          : 0n,
      )
    : 0;
  const cappedAffordable = selected
    ? Math.max(selected.minOrderQty, Math.min(selected.qtyAvailable, affordableQty))
    : 1;

  const quickQty = selected
    ? [
        { label: `Mínimo (${selected.minOrderQty})`, value: selected.minOrderQty },
        { label: `Cabe en tu tope (${cappedAffordable})`, value: cappedAffordable },
        { label: `Todo lo disponible (${selected.qtyAvailable})`, value: selected.qtyAvailable },
      ].filter((item, index, all) => all.findIndex((other) => other.value === item.value) === index)
    : [];

  function select(listing: Listing) {
    setSelectedRef(listing.listingRef);
    setQty(DEFAULT_QTY[listing.listingRef] ?? listing.minOrderQty);
    if (typeof window === "undefined") return;
    const wantsJump =
      window.matchMedia("(max-width: 999px)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!wantsJump) return;
    window.requestAnimationFrame(() => {
      orderPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  if (!selected) {
    return (
      <section className="card" aria-labelledby="catalogo-vacio">
        <h2 id="catalogo-vacio">El catálogo está vacío</h2>
        <p>
          Todavía no hay proveedores verificados cargados en esta demostración. Cuando haya uno,
          aparece aquí con su precio y su mínimo por pedido.
        </p>
      </section>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      <section className="card" aria-labelledby="filtro">
        <div className="card-head">
          <h2 id="filtro">¿Qué necesitas?</h2>
          <span className="pill">Catálogo de prueba</span>
        </div>
        <div className={styles.chips} role="group" aria-labelledby="filtro">
          <button
            type="button"
            className={styles.chip}
            aria-pressed={category === "todos"}
            onClick={() => setCategory("todos")}
          >
            Todo · {countFor("todos")}
          </button>
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={styles.chip}
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
            >
              {item} · {countFor(item)}
            </button>
          ))}
        </div>
        <p className={styles.subtle} style={{ marginTop: "var(--space-3)" }}>
          Un producto por pedido en el MVP. Un pedido es un Pact: tiene un tope, un proveedor y una
          entrega que tú confirmas.
        </p>
      </section>

      <div className={styles.catalogLayout}>
        <section aria-labelledby="proveedores">
          <div className="card-head" style={{ marginBottom: "var(--space-3)" }}>
            <h2 id="proveedores" style={{ fontSize: "var(--step-2)" }}>
              Proveedores disponibles
            </h2>
            <span className="pill pill-ok">Proveedores verificados</span>
          </div>

          {visible.length === 0 ? (
            <div className={styles.emptyState}>
              <strong>No hay productos en esta categoría</strong>
              <p style={{ margin: 0 }}>
                Prueba con “Todo” para ver los {listings.length} productos del catálogo de prueba.
              </p>
              <button type="button" className="ghost" onClick={() => setCategory("todos")}>
                Ver todos los productos
              </button>
            </div>
          ) : (
            <div className={styles.marketGrid}>
              {visible.map((listing) => {
                const isSelected = listing.listingRef === selected.listingRef;
                const isScreenOnly = listing.category === "Cursos";
                return (
                  <article
                    className={styles.marketCard}
                    key={listing.listingRef}
                    data-selected={isSelected ? "true" : undefined}
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <div className={styles.media} aria-hidden="true">
                      <span className={styles.mediaTag}>{listing.category}</span>
                      <span className={styles.mediaGlyph}>{initialsOf(listing.sku)}</span>
                    </div>

                    <div>
                      <h3 className={styles.marketTitle}>{listing.title}</h3>
                      <p className={styles.marketSupplier}>
                        <span>{listing.supplierLabel}</span>
                        {listing.supplierVerified ? (
                          <span className="pill pill-ok">Verificado</span>
                        ) : (
                          <span className="pill pill-warn">Sin verificar</span>
                        )}
                      </p>
                    </div>

                    <div className={styles.priceRow}>
                      <span className={styles.price}>{formatUsdc(listing.unitPriceBaseUnits)}</span>
                      <span className={styles.unit}>por unidad</span>
                    </div>

                    <div className={styles.stock}>
                      <span>
                        <strong>{listing.qtyAvailable}</strong> disponibles · mínimo{" "}
                        {listing.minOrderQty}
                      </span>
                      <span className="tiny muted">
                        Código {listing.sku} · se piden por {listing.itemNoun}
                      </span>
                    </div>

                    {isScreenOnly ? (
                      <p className="notice notice-accent tiny" style={{ margin: 0 }}>
                        Solo pantalla · hoja de ruta. Este curso se muestra como ejemplo y no está
                        activo en el piloto.
                      </p>
                    ) : (
                      <button
                        type="button"
                        className={isSelected ? "ghost" : undefined}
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
          )}
        </section>

        <section
          ref={orderPanel}
          id="propuesta"
          className={`card ${styles.orderPanel}`}
          aria-labelledby="propuesta-titulo"
          style={{ scrollMarginTop: "var(--space-4)" }}
        >
          <div className="card-head">
            <h2 id="propuesta-titulo">Tu pedido</h2>
            <span className="pill">Sin intereses escondidos</span>
          </div>

          <div className={styles.orderSummary}>
            <div className={styles.orderLine}>
              <span>Producto</span>
              <strong style={{ color: "var(--fg)", textAlign: "right" }}>{selected.title}</strong>
            </div>
            <div className={styles.orderLine}>
              <span>Proveedor</span>
              <span>{selected.supplierLabel}</span>
            </div>
            <div className={styles.orderLine}>
              <span>Precio unitario</span>
              <span>{formatUsdc(selected.unitPriceBaseUnits)}</span>
            </div>
          </div>

          <div className="field" style={{ marginTop: "var(--space-4)" }}>
            <label className="label" htmlFor="qty">
              Cuántas unidades
            </label>
            <QuantityStepper
              id="qty"
              value={qty}
              onChange={setQty}
              min={selected.minOrderQty}
              max={selected.qtyAvailable}
              disabled={screenOnly}
              unitLabel={`${selected.itemNoun} de ${selected.title}`}
              inputLabel={`Cuántas unidades de ${selected.title}`}
            />
            <div className={styles.quickRow} style={{ marginTop: "var(--space-2)" }}>
              {quickQty.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`ghost ${styles.quick}`}
                  aria-pressed={qty === item.value}
                  disabled={screenOnly}
                  onClick={() => setQty(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.orderTotal} aria-live="polite">
            <span>Total del pedido</span>
            <ValueSwap value={totalBaseUnits}>{formatUsdc(totalBaseUnits)}</ValueSwap>
          </div>

          <div style={{ marginTop: "var(--space-3)" }}>
            <Meter
              value={limitRatio}
              tone={limitTone as "signal" | "ok" | "warn" | "alert"}
              label="Cuánto de tu tope usa este pedido"
              meta={`Tu tope: ${formatUsdc(limitBaseUnits)}`}
              hint={overLimit ? "Te pasaste del tope" : `${Math.round(limitRatio * 100)} % usado`}
            />
          </div>

          <p className="notice" style={{ marginTop: "var(--space-4)" }}>
            {proposalText(qty, selected.supplierLabel, selected.itemNoun)}
          </p>
          <p className="tiny" style={{ margin: "var(--space-2) 0 0" }}>
            <CustodyExplainer />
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

          <div style={{ marginTop: "var(--space-4)" }}>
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
          </div>

          <div className="disclosure">
            Los montos de esta pantalla son {TEST_CURRENCY}; no es dinero real. Distribuidora Aurora
            es un proveedor ficticio del piloto.
          </div>
        </section>
      </div>
    </div>
  );
}
