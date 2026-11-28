/**
 * /portfolio — what Luis has funded (kept from the original skeleton, now wired
 * to the same adapter). Never a projected figure: only what happened.
 *
 * The page reads like a settlement statement: capital committed, capital back,
 * capital still out, and how many Pacts carry an open alert. The per-row bar is
 * the repayment ratio recorded on chain, not an estimate.
 */

import Link from "next/link";
import { Reveal } from "../../components/motion/primitives";
import { OpsShell } from "../../components/site-shell";
import { PactStatePill } from "../../components/state-pills";
import { getChainAdapter } from "../../lib/chain/adapter";
import { amountAsRatio, formatPercent, formatUsdc } from "../../lib/chain/format";
import type { PactDetail, PactSummary } from "../../lib/chain/types";
import s from "../../components/audit/observatory.module.css";

export const metadata = {
  title: "Mis Pacts — Fiapact",
};

const CLOSED_STATES = new Set(["Repaid", "Cancelled"]);

function sumBaseUnits(values: string[]): bigint {
  return values.reduce((total, value) => {
    try {
      return total + BigInt(value || "0");
    } catch {
      return total;
    }
  }, 0n);
}

function alertCount(rows: { pact: PactSummary; detail: PactDetail | null }[]): number {
  return rows.filter(
    ({ pact, detail }) =>
      pact.state === "Defaulted" ||
      pact.state === "Frozen" ||
      (detail?.order?.dispute ?? null) !== null,
  ).length;
}

export default async function PortfolioPage() {
  const adapter = getChainAdapter();
  const pacts = await adapter.listPacts();
  const funded = pacts.filter((pact) => !["Listed", "Draft"].includes(pact.state));
  const details = await Promise.all(funded.map((pact) => adapter.getPact(pact.pactRef)));
  const rows = funded.map((pact, index) => ({ pact, detail: details[index] ?? null }));

  const committed = sumBaseUnits(funded.map((pact) => pact.amountBaseUnits));
  const returned = sumBaseUnits(rows.map(({ detail }) => detail?.repaidBaseUnits ?? "0"));
  const outstanding = sumBaseUnits(rows.map(({ detail }) => detail?.outstandingBaseUnits ?? "0"));
  const returnedRatio = committed > 0n ? Number(returned) / Number(committed) : 0;
  const open = alertCount(rows);
  const closed = rows.filter(({ pact }) => CLOSED_STATES.has(pact.state)).length;

  return (
    <OpsShell subtitle="Fondeador · mis Pacts">
      <div className="page-head">
        <div>
          <h1>Mis Pacts</h1>
          <p>
            Lo que fondeaste, lo que ya volvió y lo que falta. Sin cifras proyectadas: solo lo que
            ocurrió.
          </p>
        </div>
        <span className="pill">Dólares digitales de prueba</span>
      </div>

      {funded.length === 0 ? (
        <div className={s.empty} role="status">
          <p className={s.emptyTitle}>Todavía no has fondeado ningún Pact</p>
          <p className={s.emptyBody}>
            Cuando fondees uno, aquí aparecen el monto comprometido, lo devuelto y lo que sigue en
            custodia o pendiente. Hasta entonces esta página queda vacía a propósito: no se muestra
            un portafolio de ejemplo.
          </p>
          <Link className="button accent" href="/funder">
            Ver los Pacts disponibles
          </Link>
        </div>
      ) : (
        <>
          <Reveal>
            <div className={s.telemetryGrid}>
              <div className={s.metric}>
                <span className={s.metricLabel}>Pacts fondeados</span>
                <span className={s.metricValue}>{funded.length}</span>
                <span className={s.metricHint}>
                  {closed} cerrado(s) · {funded.length - closed} en curso
                </span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Capital fondeado</span>
                <span className={s.metricValue}>{formatUsdc(committed.toString())}</span>
                <span className={s.metricHint}>suma de las líneas que fondeaste</span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Devuelto</span>
                <span className={s.metricValue} data-tone="ok">
                  {formatUsdc(returned.toString())}
                </span>
                <span className={s.metricHint}>
                  {formatPercent(returnedRatio)} del capital comprometido
                </span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Pendiente</span>
                <span className={s.metricValue} data-tone={outstanding > 0n ? "signal" : "ok"}>
                  {formatUsdc(outstanding.toString())}
                </span>
                <span className={s.metricHint}>depende de las ventas que se registren</span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Con alerta abierta</span>
                <span className={s.metricValue} data-tone={open > 0 ? "alert" : "ok"}>
                  {open}
                </span>
                <span className={s.metricHint}>
                  {open > 0 ? "disputa, línea pausada o incumplimiento" : "sin disputas ni líneas pausadas"}
                </span>
              </div>
            </div>
          </Reveal>

          <div className="table-wrap" style={{ marginTop: "var(--space-5)" }}>
            <table>
              <caption>Pacts fondeados por Luis · datos de prueba del piloto</caption>
              <thead>
                <tr>
                  <th scope="col">Pact</th>
                  <th scope="col">Quien pide</th>
                  <th scope="col">Línea</th>
                  <th className="num" scope="col">
                    Monto
                  </th>
                  <th scope="col">Devolución</th>
                  <th className="num" scope="col">
                    Devuelto
                  </th>
                  <th className="num" scope="col">
                    Pendiente
                  </th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ pact, detail }) => {
                  const ratio = amountAsRatio(
                    detail?.repaidBaseUnits ?? "0",
                    pact.amountBaseUnits,
                  );
                  return (
                    <tr key={pact.pactRef}>
                      <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                        <Link href={`/pact/${pact.pactRef}`}>Pact #{pact.pactRef}</Link>
                      </th>
                      <td>{pact.borrowerLabel}</td>
                      <td className="tiny">
                        <span className="mono">{pact.sku}</span> · {pact.qty} u.
                      </td>
                      <td className="num">{formatUsdc(pact.amountBaseUnits)}</td>
                      <td style={{ minWidth: 120 }}>
                        <span className={s.miniTrack} aria-hidden="true">
                          <span style={{ width: `${Math.round(ratio * 100)}%` }} />
                        </span>
                        <span className="tiny muted">{formatPercent(ratio)}</span>
                      </td>
                      <td className="num">{formatUsdc(detail?.repaidBaseUnits ?? "0")}</td>
                      <td className="num">{formatUsdc(detail?.outstandingBaseUnits ?? "0")}</td>
                      <td>
                        <PactStatePill state={pact.state} />
                        {detail?.order?.dispute ? (
                          <div>
                            <span className="pill pill-alert">disputa</span>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="disclosure">
        Este piloto no publica cifras proyectadas ni promete resultado alguno. Los montos son
        dólares digitales de prueba.
      </div>
    </OpsShell>
  );
}
