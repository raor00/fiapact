"use client";

/**
 * Public audit explorer (spec 004 §7) — read-only, no backend, no indexer.
 *
 * The page proves two things the judge can check without trusting this UI: the
 * single-line order hash recomputes to the recorded value, and the stored level
 * can be rebuilt from the public event stream. Everything else here is
 * navigation over the same decoded set, with an explicit shape for the three
 * states that matter: empty, filtered-to-nothing, and unprovable.
 */

import { useMemo, useRef, useState } from "react";
import { PILOT_LC } from "../../lib/honesty-labels";
import { ORIGIN_FILTERS, ORIGIN_LABELS } from "../../lib/chain/event-labels";
import { explorerAddressUrl, explorerTxUrl } from "../../lib/chain/explorer";
import {
  formatCaracasDateTime,
  formatPercent,
  formatUsdc,
  truncateRef,
} from "../../lib/chain/format";
import { runIntegrityReport } from "../../lib/chain/verify";
import type {
  AuditEvent,
  ClusterInfo,
  IntegrityReport,
  Listing,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  SupplierProfileView,
} from "../../lib/chain/types";
import {
  legState,
  type DataIssue,
  type DayGroup,
  type PactRail,
} from "../../lib/audit/telemetry";
import { AgentPill } from "../../components/state-pills";
import { PactStatePill } from "../../components/state-pills";
import { dataSourceLabel } from "../../lib/honesty-labels";
import { DataQualityPanel } from "../../components/audit/data-quality";
import { EventTimeline } from "../../components/audit/event-timeline";
import { IntegrityReportPanel } from "../../components/audit/integrity-report";
import { LedgerTable } from "../../components/audit/ledger-table";
import s from "../../components/audit/observatory.module.css";

export type VerifierEntry = {
  pactRef: string;
  label: string;
  order: PurchaseOrderView;
  listingVersion: number;
  pactInvoiceHashHex: string | null;
};

type Props = {
  events: AuditEvent[];
  groups: DayGroup[];
  pacts: PactSummary[];
  details: PactDetail[];
  rails: PactRail[];
  issues: DataIssue[];
  supplier: SupplierProfileView;
  listings: Listing[];
  verifierEntries: VerifierEntry[];
  cluster: ClusterInfo;
  mode: "fixture" | "live";
  profileLevel: number;
  defaultPactRef: string;
  nowUnix: number;
};

const VIEWS = [
  { id: "timeline", label: "Línea de tiempo" },
  { id: "tabla", label: "Tabla densa" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

export function AuditExplorer({
  events,
  groups,
  pacts,
  details,
  rails,
  issues,
  supplier,
  listings,
  verifierEntries,
  cluster,
  mode,
  profileLevel,
  defaultPactRef,
  nowUnix,
}: Props) {
  const [origin, setOrigin] = useState<(typeof ORIGIN_FILTERS)[number]["value"]>("todos");
  const [pactFilter, setPactFilter] = useState<string>("todos");
  const [borrowerRef, setBorrowerRef] = useState<string>("");
  const [supplierRef, setSupplierRef] = useState<string>("");
  const [verifyPactRef, setVerifyPactRef] = useState<string>(defaultPactRef);
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [view, setView] = useState<ViewId>("timeline");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (origin !== "todos" && event.origin !== origin) return false;
        if (pactFilter !== "todos" && event.pactRef !== pactFilter) return false;
        if (borrowerRef.trim() && event.borrowerRef !== borrowerRef.trim()) return false;
        if (supplierRef.trim() && event.supplierRef !== supplierRef.trim()) return false;
        return true;
      }),
    [events, origin, pactFilter, borrowerRef, supplierRef],
  );

  const filteredGroups = useMemo(() => {
    const ids = new Set(filtered.map((event) => event.id));
    return groups
      .map((group) => ({ ...group, events: group.events.filter((event) => ids.has(event.id)) }))
      .filter((group) => group.events.length > 0);
  }, [filtered, groups]);

  const selectedDetail =
    details.find((detail) => detail.summary.pactRef === verifyPactRef) ?? details[0] ?? null;
  const selectedListing = listings.find(
    (listing) => listing.sku === selectedDetail?.summary.sku,
  );

  const filtersActive =
    origin !== "todos" || pactFilter !== "todos" || borrowerRef.trim() !== "" || supplierRef.trim() !== "";

  function resetFilters() {
    setOrigin("todos");
    setPactFilter("todos");
    setBorrowerRef("");
    setSupplierRef("");
  }

  async function verify() {
    setBusy(true);
    setVerifyError(null);
    try {
      const entries = verifierEntries.filter((entry) => entry.pactRef === verifyPactRef);
      const next = await runIntegrityReport({
        events,
        orders: entries.map((entry) => ({
          order: entry.order,
          listingVersion: entry.listingVersion,
          label: entry.label,
          pactInvoiceHashHex: entry.pactInvoiceHashHex,
        })),
        profileLevel,
        nowUnix,
      });
      setReport(next);
    } catch (cause) {
      setReport(null);
      setVerifyError(`No se pudo verificar: ${(cause as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = VIEWS.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    setView(VIEWS[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className={s.observatory}>
      {/* ------------------------------------------------ pacts observados */}
      <section className={s.frame} aria-labelledby="pacts-observados">
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Selección</p>
              <h2 id="pacts-observados">Pacts observados</h2>
            </div>
            <span className="pill">
              {rails.length} Pact(s) · {dataSourceLabel(mode, cluster.cluster)}
            </span>
          </div>

          {rails.length === 0 ? (
            <div className={s.empty}>
              <p className={s.emptyTitle}>Todavía no hay un Pact que observar</p>
              <p className={s.emptyBody}>
                Cuando el oficial confirme los términos de un pedido, su rastro aparece aquí. La
                vista no adelanta un Pact que la cadena no tenga.
              </p>
            </div>
          ) : (
            <div className={s.pactRail}>
              {rails.map((rail) => (
                <button
                  key={rail.pactRef}
                  type="button"
                  className={s.pactRow}
                  data-selected={rail.pactRef === selectedDetail?.summary.pactRef}
                  aria-pressed={rail.pactRef === selectedDetail?.summary.pactRef}
                  onClick={() => {
                    setVerifyPactRef(rail.pactRef);
                    setReport(null);
                    setVerifyError(null);
                  }}
                  style={{ textAlign: "left", cursor: "pointer" }}
                >
                  <span>
                    <span className={s.pactRowTitle}>
                      Pact #{rail.pactRef}
                      <PactStatePill state={rail.state} />
                      {rail.disputed ? <span className="pill pill-alert">Disputa</span> : null}
                      {!rail.hasVerifiableOrder ? (
                        <span className="pill pill-warn">sin pedido verificable</span>
                      ) : null}
                    </span>
                    <span className={s.pactRowMeta}>
                      {rail.borrowerLabel} · <span className="mono">{rail.sku}</span> ·{" "}
                      {rail.eventCount} evento(s)
                      {rail.lastUnix !== null
                        ? ` · último ${formatCaracasDateTime(rail.lastUnix)}`
                        : ""}
                    </span>
                    <span className={s.miniTrack} aria-hidden="true" style={{ marginTop: 8 }}>
                      <span style={{ width: `${Math.round(rail.repaidShare * 100)}%` }} />
                    </span>
                  </span>
                  <span className={s.pactRowNumbers}>
                    <span>
                      fondeado <b>{formatUsdc(rail.amountBaseUnits)}</b>
                    </span>
                    <span>
                      devuelto <b>{formatUsdc(rail.repaidBaseUnits)}</b>
                    </span>
                    <span>
                      pendiente <b>{formatUsdc(rail.outstandingBaseUnits)}</b>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------ money trail */}
      {selectedDetail ? (
        <section className={s.frame} aria-labelledby="rastro">
          <div className={s.frameBody}>
            <div className={s.panelHead}>
              <div>
                <p className={s.panelKicker}>Rastro del dinero</p>
                <h2 id="rastro">Pact #{selectedDetail.summary.pactRef}</h2>
              </div>
              <span className="pill">
                {formatPercent(
                  Number(selectedDetail.repaidBaseUnits) /
                    Number(selectedDetail.summary.amountBaseUnits || "1"),
                )}{" "}
                cobrado
              </span>
            </div>

            <ul className="stepper">
              {selectedDetail.trail.map((leg, index) => {
                const state = legState(leg, index, selectedDetail.trail.length);
                return (
                  <li key={leg.stage} data-state={state}>
                    <span className="mark" aria-hidden="true">
                      {state === "blocked" ? "!" : state === "current" ? "•" : "✓"}
                    </span>
                    <div>
                      <div className="row" style={{ gap: "var(--space-2)" }}>
                        <span className="stage">{leg.stage}</span>
                        {leg.origin === "agente" ? <AgentPill /> : null}
                        <span className="pill">{ORIGIN_LABELS[leg.origin]}</span>
                        {state === "blocked" ? (
                          <span className="pill pill-alert">en disputa</span>
                        ) : null}
                      </div>
                      <div className="detail">
                        {leg.from} → {leg.to}
                        {leg.amountBaseUnits
                          ? ` · ${formatUsdc(leg.amountBaseUnits)}`
                          : " · sin movimiento de fondos"}
                      </div>
                      <div className="tiny muted">
                        {leg.events.join(" + ") || "—"}
                        {leg.signatureRef ? (
                          <>
                            {" · "}
                            <a
                              href={explorerTxUrl(leg.signatureRef, cluster.cluster, cluster.rpcUrl)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              comprobante {truncateRef(leg.signatureRef, 4, 4)}
                            </a>
                          </>
                        ) : (
                          " · sin comprobante asociado"
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <h3 style={{ marginTop: "var(--space-5)" }}>Trazabilidad por producto</h3>
            <div className="table-wrap">
              <table>
                <caption>
                  {selectedDetail.inventory.sku} ·{" "}
                  {selectedListing?.title ?? "publicación del piloto"} ·{" "}
                  {dataSourceLabel(mode, cluster.cluster)}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th className="num" scope="col">
                      Pedido
                    </th>
                    <th className="num" scope="col">
                      Entregado confirmado
                    </th>
                    <th className="num" scope="col">
                      Liberado por tiempo
                    </th>
                    <th className="num" scope="col">
                      Vendido verificado
                    </th>
                    <th className="num" scope="col">
                      Vendido declarado
                    </th>
                    <th className="num" scope="col">
                      Disponible
                    </th>
                    <th className="num" scope="col">
                      Pedidos abiertos
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                      <span className="mono">{selectedDetail.inventory.sku}</span>
                    </th>
                    <td className="num">{selectedDetail.inventory.orderedQty}</td>
                    <td className="num">{selectedDetail.inventory.deliveredQty}</td>
                    <td className="num">{selectedDetail.inventory.releasedByTimeoutQty}</td>
                    <td className="num">{selectedDetail.inventory.soldVerifiedQty}</td>
                    <td className="num">{selectedDetail.inventory.soldDeclaredQty}</td>
                    <td className="num">{selectedDetail.inventory.onHandQty}</td>
                    <td className="num">{selectedDetail.inventory.openOrderQty}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {selectedDetail.inventory.oversoldQty > 0 ? (
              <p className="notice notice-alert">
                Sobrevendido: +{selectedDetail.inventory.oversoldQty} — bloqueado para reposición.
              </p>
            ) : null}
            <p className="tiny muted" style={{ marginTop: "var(--space-2)" }}>
              Origen de las ventas: las unidades «vendido verificado» entran por cobro con QR; las
              «vendido declarado» entran por Pago Móvil o efectivo en el cierre del día. Los pedidos
              del agente llevan la etiqueta <strong>Agente</strong> y salen de la reserva de ventas
              propias de Carmen.
            </p>
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------------------- verificador */}
      <section className={s.frame} aria-labelledby="verificador">
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Prueba independiente</p>
              <h2 id="verificador">Verificar en cadena</h2>
            </div>
            <span className="pill">Dos pruebas · se recalculan aquí</span>
          </div>

          <div className={s.controls}>
            <div className={s.controlField}>
              <label className={s.controlLabel} htmlFor="verify-pact">
                Pact a verificar
              </label>
              <select
                id="verify-pact"
                value={verifyPactRef}
                onChange={(event) => {
                  setVerifyPactRef(event.target.value);
                  setReport(null);
                  setVerifyError(null);
                }}
              >
                {pacts.map((pact) => (
                  <option key={pact.pactRef} value={pact.pactRef}>
                    Pact #{pact.pactRef} · {pact.sku}
                  </option>
                ))}
              </select>
            </div>
            <div className={s.controlActions}>
              <button type="button" onClick={verify} disabled={busy} className="accent">
                {busy ? "Verificando…" : "Verificar"}
              </button>
              {report ? (
                <button type="button" className="ghost" onClick={() => setReport(null)}>
                  Limpiar resultado
                </button>
              ) : null}
            </div>
          </div>

          <p className="tiny muted">
            Huella del pedido: se recalcula sha256 sobre los 48 bytes canónicos (publicación,
            versión, cantidad y precio unitario) y se compara con la registrada. Nivel: se
            reconstruye desde los eventos y se compara con el perfil.
          </p>

          {verifyError ? <p className="notice notice-alert">{verifyError}</p> : null}

          {report ? (
            <IntegrityReportPanel
              report={report}
              clockLabel={`${mode === "fixture" ? "reloj del fixture" : "hora del clúster"} · ${formatCaracasDateTime(report.checkedAtUnix)} (America/Caracas)`}
            />
          ) : (
            <div className={s.empty}>
              <p className={s.emptyTitle}>Sin resultado todavía</p>
              <p className={s.emptyBody}>
                Elegí un Pact y tocá «Verificar». El recálculo ocurre en tu navegador; esta pantalla
                no le pide permiso al servidor para aprobarse a sí misma.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- proveedor */}
      <section className={s.frame} aria-labelledby="proveedor">
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Contraparte</p>
              <h2 id="proveedor">Proveedor: KYB y contadores</h2>
            </div>
            {supplier.kybVerified ? (
              <span className="pill pill-ok">KYB verificado · {PILOT_LC}</span>
            ) : (
              <span className="pill pill-warn">KYB pendiente</span>
            )}
          </div>
          <dl className="kv">
            <dt>Proveedor</dt>
            <dd>{supplier.supplierLabel}</dd>
            <dt>Cuenta</dt>
            <dd>
              <span className="mono">{truncateRef(supplier.accountRef, 8, 6)}</span>
              {" · "}
              <a
                href={explorerAddressUrl(supplier.accountRef, cluster.cluster, cluster.rpcUrl)}
                target="_blank"
                rel="noreferrer"
              >
                abrir en el explorador
              </a>
            </dd>
            <dt>Vence</dt>
            <dd>{formatCaracasDateTime(supplier.verificationExpiresAtUnix)} (America/Caracas)</dd>
            <dt>Referencia de screening</dt>
            <dd className="mono">{supplier.screeningRefTruncated}</dd>
            <dt>Entregas liberadas</dt>
            <dd>{supplier.ordersReleased}</dd>
            <dt>Reembolsos por no envío</dt>
            <dd>{supplier.ordersRefundedNotShipped}</dd>
            <dt>Disputas en contra</dt>
            <dd>
              {supplier.disputesAgainst} · perdidas {supplier.disputesLost}
            </dd>
          </dl>
          <p className="tiny muted">
            Ningún dato personal aparece aquí: la cadena guarda indicadores y referencias salteadas,
            nunca nombres, RIF, cédulas ni teléfonos.
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------ calidad de datos */}
      <DataQualityPanel issues={issues} />

      {/* ------------------------------------------------------------- libro */}
      <section className={s.frame} aria-labelledby="libro">
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Libro de eventos</p>
              <h2 id="libro">
                {filtered.length} mostrados de {events.length}
              </h2>
            </div>
            <span className="pill">Hora de America/Caracas</span>
          </div>

          <div className={s.controls}>
            <div className={s.controlField}>
              <label className={s.controlLabel} htmlFor="filter-pact">
                Pact
              </label>
              <select
                id="filter-pact"
                value={pactFilter}
                onChange={(event) => setPactFilter(event.target.value)}
              >
                <option value="todos">Todos los Pacts</option>
                {pacts.map((pact) => (
                  <option key={pact.pactRef} value={pact.pactRef}>
                    Pact #{pact.pactRef}
                  </option>
                ))}
              </select>
            </div>
            <div className={s.controlField}>
              <label className={s.controlLabel} htmlFor="filter-borrower">
                Comercio (cuenta)
              </label>
              <input
                id="filter-borrower"
                value={borrowerRef}
                onChange={(event) => setBorrowerRef(event.target.value)}
                placeholder="pega la cuenta del comercio"
                className="mono"
                spellCheck={false}
              />
            </div>
            <div className={s.controlField}>
              <label className={s.controlLabel} htmlFor="filter-supplier">
                Proveedor (cuenta)
              </label>
              <input
                id="filter-supplier"
                value={supplierRef}
                onChange={(event) => setSupplierRef(event.target.value)}
                placeholder="pega la cuenta del proveedor"
                className="mono"
                spellCheck={false}
              />
            </div>
            <div className={s.controlField}>
              <span className={s.controlLabel} id="filtro-origen">
                Origen
              </span>
              <div className={s.segmented} role="group" aria-labelledby="filtro-origen">
                {ORIGIN_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={origin === option.value}
                    onClick={() => setOrigin(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.controlActions}>
              <button type="button" className="ghost" onClick={resetFilters} disabled={!filtersActive}>
                Limpiar filtros
              </button>
            </div>
          </div>

          <p className="tiny muted" aria-live="polite" style={{ marginTop: 0 }}>
            {filtersActive
              ? `${filtered.length} evento(s) coinciden con los filtros activos.`
              : `${events.length} evento(s) en el registro completo.`}
          </p>

          {events.length === 0 ? (
            <div className={s.empty}>
              <p className={s.emptyTitle}>El registro está vacío</p>
              <p className={s.emptyBody}>
                No hay eventos decodificados para mostrar. En modo live esto ocurre cuando el
                programa todavía no emitió nada o el RPC no respondió; en modo fixture, cuando el
                fixture no trae eventos. Ninguna de las dos se rellena con datos de ejemplo.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className={s.empty}>
              <p className={s.emptyTitle}>Ningún evento con esos filtros</p>
              <p className={s.emptyBody}>
                Los filtros se aplican sobre {events.length} eventos decodificados. Probá con «Todos
                los Pacts» u otro origen.
              </p>
              <button type="button" className="ghost" onClick={resetFilters}>
                Limpiar filtros
              </button>
            </div>
          ) : (
            <>
              <div className="tabs" role="tablist" aria-label="Vista del libro de eventos">
                {VIEWS.map((item, index) => (
                  <button
                    key={item.id}
                    ref={(node) => {
                      tabRefs.current[index] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${item.id}`}
                    aria-selected={view === item.id}
                    aria-controls={`panel-${item.id}`}
                    tabIndex={view === item.id ? 0 : -1}
                    onClick={() => setView(item.id)}
                    onKeyDown={(event) => onTabKeyDown(event, index)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div
                role="tabpanel"
                id={`panel-${view}`}
                aria-labelledby={`tab-${view}`}
                tabIndex={0}
              >
                {view === "timeline" ? (
                  <EventTimeline groups={filteredGroups} cluster={cluster} />
                ) : (
                  <LedgerTable events={[...filtered].reverse()} cluster={cluster} />
                )}
              </div>
            </>
          )}

          <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
            En modo fixture las firmas son referencias de prueba, no transacciones reales. Con
            NEXT_PUBLIC_FIAPACT_MODE=live esta vista se llena con getSignaturesForAddress y la
            decodificación de eventos de Anchor, sin base de datos ni indexador.
          </p>
        </div>
      </section>
    </div>
  );
}
