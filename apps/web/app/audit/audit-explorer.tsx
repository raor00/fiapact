"use client";

/**
 * Public audit explorer (spec 004 §7) — read-only, no backend, no indexer.
 *
 * The page proves two things the judge can check without trusting this UI:
 * the single-line order hash recomputes to the recorded value, and the stored
 * merchant level can be rebuilt from the public event stream.
 */

import { useMemo, useState } from "react";
import {
  ORIGIN_FILTERS,
  ORIGIN_LABELS,
  eventGloss,
} from "../../lib/chain/event-labels";
import { clusterLabel, explorerCaveat, explorerTxUrl } from "../../lib/chain/explorer";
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
import { AgentPill, FixturePill } from "../../components/state-pills";

type VerifierEntry = {
  pactRef: string;
  label: string;
  order: PurchaseOrderView;
  listingVersion: number;
  pactInvoiceHashHex: string | null;
};

type Props = {
  events: AuditEvent[];
  pacts: PactSummary[];
  details: PactDetail[];
  supplier: SupplierProfileView;
  listings: Listing[];
  verifierEntries: VerifierEntry[];
  cluster: ClusterInfo;
  mode: "fixture" | "live";
  disclosure: string;
  profileLevel: number;
  defaultPactRef: string;
  nowUnix: number;
};

export function AuditExplorer({
  events,
  pacts,
  details,
  supplier,
  listings,
  verifierEntries,
  cluster,
  mode,
  disclosure,
  profileLevel,
  defaultPactRef,
  nowUnix,
}: Props) {
  const [origin, setOrigin] = useState<(typeof ORIGIN_FILTERS)[number]["value"]>("todos");
  const [pactRef, setPactRef] = useState<string>(defaultPactRef);
  const [borrowerRef, setBorrowerRef] = useState<string>("");
  const [supplierRef, setSupplierRef] = useState<string>("");
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (origin !== "todos" && event.origin !== origin) return false;
        if (pactRef !== "todos" && event.pactRef !== pactRef) return false;
        if (borrowerRef.trim() && event.borrowerRef !== borrowerRef.trim()) return false;
        if (supplierRef.trim() && event.supplierRef !== supplierRef.trim()) return false;
        return true;
      }),
    [events, origin, pactRef, borrowerRef, supplierRef],
  );

  const selectedDetail = details.find((detail) => detail.summary.pactRef === pactRef) ?? details[0];
  const selectedListing = listings.find(
    (listing) => listing.sku === selectedDetail?.summary.sku,
  );

  async function verify() {
    setBusy(true);
    setVerifyError(null);
    try {
      const entries = verifierEntries.filter((entry) => entry.pactRef === pactRef);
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
      setVerifyError(`No se pudo verificar: ${(cause as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function copySignature(signature: string) {
    try {
      await navigator.clipboard.writeText(signature);
      setCopied(signature);
    } catch {
      setCopied(null);
    }
  }

  const caveat = explorerCaveat(cluster.cluster);

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="card" aria-labelledby="cabecera">
        <div className="card-head">
          <h2 id="cabecera">Cabecera del registro</h2>
          {mode === "fixture" ? (
            <FixturePill />
          ) : (
            <span className="pill pill-ok">En vivo</span>
          )}
        </div>
        <dl className="kv">
          <dt>Programa</dt>
          <dd className="mono truncate">{cluster.programId}</dd>
          <dt>Clúster</dt>
          <dd>{clusterLabel(cluster.cluster, cluster.rpcUrl)}</dd>
          <dt>Eventos decodificados</dt>
          <dd>
            {events.length} de {events.length} (sin backend: solo firmas del programa)
          </dd>
          <dt>Fuente</dt>
          <dd>{mode === "fixture" ? "Fixture etiquetado" : "RPC del clúster"}</dd>
        </dl>
        <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
          {disclosure}
        </p>
        {caveat ? <p className="notice notice-warn tiny">{caveat}</p> : null}
      </section>

      <section className="card" aria-labelledby="verificador">
        <div className="card-head">
          <h2 id="verificador">Verificar en cadena</h2>
          <span className="pill">Dos pruebas independientes</span>
        </div>
        <div className="row" style={{ marginBottom: "var(--space-3)" }}>
          <button type="button" onClick={verify} disabled={busy} className="accent">
            {busy ? "Verificando…" : "Verificar"}
          </button>
          <label className="tiny muted" htmlFor="verify-pact">
            Pact a verificar
          </label>
          <select
            id="verify-pact"
            value={pactRef}
            onChange={(event) => {
              setPactRef(event.target.value);
              setReport(null);
            }}
            style={{ maxWidth: 220 }}
          >
            {pacts.map((pact) => (
              <option key={pact.pactRef} value={pact.pactRef}>
                Pact #{pact.pactRef} · {pact.sku}
              </option>
            ))}
          </select>
        </div>

        <p className="tiny muted">
          Huella del pedido: se recalcula sha256 sobre los 48 bytes canónicos
          (publicación, versión, cantidad y precio unitario) y se compara con la registrada. Nivel:
          se reconstruye desde los eventos y se compara con el perfil.
        </p>

        <div aria-live="polite">
          {verifyError ? <p className="notice notice-alert">{verifyError}</p> : null}
          {report ? (
            <div className="stack">
              <p className={report.allOk ? "notice notice-ok" : "notice notice-alert"}>
                <strong>{report.allOk ? "COINCIDE" : "NO COINCIDE"}</strong> ·{" "}
                {report.allOk
                  ? "las dos pruebas pasan sobre los datos renderizados."
                  : "al menos una prueba falla; no confíes en esta vista."}
              </p>
              <div className="table-wrap">
                <table>
                  <caption>
                    Resultado de las pruebas ·{" "}
                    {mode === "fixture" ? "reloj del fixture" : "hora del clúster"}:{" "}
                    {formatCaracasDateTime(report.checkedAtUnix)} (America/Caracas)
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Prueba</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Recalculado</th>
                      <th scope="col">Registrado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.proofs.map((item) => (
                      <tr key={`${item.id}-${item.label}`}>
                        <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                          {item.label}
                          <div className="tiny muted">{item.note}</div>
                        </th>
                        <td>
                          <span className={item.ok ? "pill pill-ok" : "pill pill-alert"}>
                            {item.ok
                              ? item.id === "level-replay"
                                ? "NIVEL VERIFICADO"
                                : "COINCIDE"
                              : item.id === "level-replay"
                                ? "NIVEL NO COINCIDE"
                                : "NO COINCIDE"}
                          </span>
                        </td>
                        <td className="mono tiny truncate">{item.expected}</td>
                        <td className="mono tiny truncate">{item.actual}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {selectedDetail ? (
        <section className="card" aria-labelledby="rastro">
          <div className="card-head">
            <h2 id="rastro">Rastro del dinero · Pact #{selectedDetail.summary.pactRef}</h2>
            <span className="pill">
              {formatPercent(
                Number(selectedDetail.repaidBaseUnits) / Number(selectedDetail.summary.amountBaseUnits || "1"),
              )}{" "}
              cobrado
            </span>
          </div>
          <ul className="stepper">
            {selectedDetail.trail.map((leg) => (
              <li
                key={leg.stage}
                data-state={leg.events.includes("DisputeOpened") ? "blocked" : "done"}
              >
                <span className="mark" aria-hidden="true">
                  {leg.events.includes("DisputeOpened") ? "!" : "✓"}
                </span>
                <div>
                <div className="row" style={{ gap: "var(--space-2)" }}>
                  <span className="stage">{leg.stage}</span>
                  {leg.origin === "agente" ? <AgentPill /> : null}
                  <span className="pill">{ORIGIN_LABELS[leg.origin]}</span>
                </div>
                <div className="detail">
                  {leg.from} → {leg.to}
                  {leg.amountBaseUnits ? ` · ${formatUsdc(leg.amountBaseUnits)}` : " · sin movimiento de fondos"}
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
                        ver en el explorador
                      </a>
                    </>
                  ) : null}
                </div>
                </div>
              </li>
            ))}
          </ul>

          <h3 style={{ marginTop: "var(--space-4)" }}>Trazabilidad por producto</h3>
          <div className="table-wrap">
            <table>
              <caption>
                {selectedDetail.inventory.sku} · {selectedListing?.title ?? "publicación de prueba"} ·
                datos de prueba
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
        </section>
      ) : null}

      <section className="card" aria-labelledby="proveedor">
        <div className="card-head">
          <h2 id="proveedor">Proveedor: KYB y contadores</h2>
          {mode === "fixture" ? (
            <FixturePill />
          ) : (
            <span className="pill pill-ok">En vivo</span>
          )}
        </div>
        <dl className="kv">
          <dt>Proveedor</dt>
          <dd>{supplier.supplierLabel}</dd>
          <dt>KYB</dt>
          <dd>
            {supplier.kybVerified ? (
              <span className="pill pill-ok">Verificado · simulado</span>
            ) : (
              <span className="pill pill-warn">Pendiente</span>
            )}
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
      </section>

      <section className="card" aria-labelledby="libro">
        <div className="card-head">
          <h2 id="libro">Libro de eventos</h2>
          <span className="pill">
            {filtered.length} mostrados · {events.length} totales
          </span>
        </div>

        <form className="row" style={{ marginBottom: "var(--space-3)" }} aria-label="Filtros del libro">
          <label className="tiny muted" htmlFor="filter-pact">
            Pact
          </label>
          <select
            id="filter-pact"
            value={pactRef}
            onChange={(event) => setPactRef(event.target.value)}
            style={{ maxWidth: 220 }}
          >
            <option value="todos">Todos los Pacts</option>
            {pacts.map((pact) => (
              <option key={pact.pactRef} value={pact.pactRef}>
                Pact #{pact.pactRef}
              </option>
            ))}
          </select>
          <label className="tiny muted" htmlFor="filter-borrower">
            Comercio (PDA)
          </label>
          <input
            id="filter-borrower"
            value={borrowerRef}
            onChange={(event) => setBorrowerRef(event.target.value)}
            placeholder="pega la cuenta del comercio"
            style={{ maxWidth: 240 }}
          />
          <label className="tiny muted" htmlFor="filter-supplier">
            Proveedor (PDA)
          </label>
          <input
            id="filter-supplier"
            value={supplierRef}
            onChange={(event) => setSupplierRef(event.target.value)}
            placeholder="pega la cuenta del proveedor"
            style={{ maxWidth: 240 }}
          />
          <span className="tiny muted" id="filtro-origen">
            Origen
          </span>
          <div className="row" role="group" aria-labelledby="filtro-origen" style={{ gap: "var(--space-1)" }}>
            {ORIGIN_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={origin === option.value ? undefined : "ghost"}
                aria-pressed={origin === option.value}
                onClick={() => setOrigin(option.value)}
                style={{ padding: "2px var(--space-3)" }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </form>

        <div className="table-wrap">
          <table>
            <caption>
              Orden cronológico inverso · hora de America/Caracas · enlaces al explorador según el
              clúster configurado
            </caption>
            <thead>
              <tr>
                <th scope="col">Hora</th>
                <th scope="col">Evento</th>
                <th scope="col">Origen</th>
                <th scope="col">Pact / pedido</th>
                <th className="num" scope="col">
                  Monto
                </th>
                <th scope="col">Prueba</th>
              </tr>
            </thead>
            <tbody>
              {[...filtered].reverse().map((event) => (
                <tr key={event.id}>
                  <td className="tiny">{formatCaracasDateTime(event.atUnix)}</td>
                  <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                    <span className="mono">{event.event}</span>
                    <div className="tiny muted">{eventGloss(event.event)}</div>
                  </th>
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
                    {event.amountBaseUnits ? formatUsdc(event.amountBaseUnits) : "—"}
                  </td>
                  <td className="tiny">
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
                        style={{ padding: "0 var(--space-2)", fontSize: "0.72rem" }}
                        onClick={() => copySignature(event.signatureRef)}
                      >
                        {copied === event.signatureRef ? "Copiada" : "Copiar firma"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>No hay eventos con esos filtros.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
          En modo fixture las firmas son referencias de prueba, no transacciones reales. Con
          NEXT_PUBLIC_FIAPACT_MODE=live esta tabla se llena con getSignaturesForAddress y la
          decodificación de eventos de Anchor, sin base de datos ni indexador.
        </p>
      </section>
    </div>
  );
}
