/**
 * /portfolio — what Luis has funded (kept from the original skeleton, now wired
 * to the same adapter). Never a projected figure: only what happened.
 */

import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { PactStatePill } from "../../components/state-pills";
import { getChainAdapter } from "../../lib/chain/adapter";
import { formatUsdc } from "../../lib/chain/format";

export const metadata = {
  title: "Mis Pacts — Fiapact",
};

export default async function PortfolioPage() {
  const adapter = getChainAdapter();
  const pacts = await adapter.listPacts();
  const funded = pacts.filter((pact) => !["Listed", "Draft"].includes(pact.state));
  const details = await Promise.all(funded.map((pact) => adapter.getPact(pact.pactRef)));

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
        <p className="notice">
          Todavía no has fondeado ningún Pact. <Link href="/funder">Ver los disponibles</Link>.
        </p>
      ) : (
        <div className="table-wrap">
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
              {funded.map((pact, index) => {
                const detail = details[index];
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
                    <td className="num">{formatUsdc(detail?.repaidBaseUnits ?? "0")}</td>
                    <td className="num">{formatUsdc(detail?.outstandingBaseUnits ?? "0")}</td>
                    <td>
                      <PactStatePill state={pact.state} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="disclosure">
        Este piloto no publica cifras proyectadas ni promete resultado alguno. Los montos son dólares
        digitales de prueba.
      </div>
    </OpsShell>
  );
}
