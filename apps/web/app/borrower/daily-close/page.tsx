/**
 * /borrower/daily-close — close the day (spec 004 §3.1 B5).
 *
 * One Caracas business date, one close, one honest amber state while a Pago
 * Móvil share is still pending. No weekly close on screen.
 */

import { ActionButton } from "../../../components/action-button";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatBusinessDate, formatUsdc } from "../../../lib/chain/format";

export const metadata = {
  title: "Cierre del día — Fiapact",
};

export default async function BorrowerDailyClosePage() {
  const adapter = getChainAdapter();
  const [close, pacts] = await Promise.all([adapter.getDailyClose(), adapter.listPacts()]);
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

  const pending = BigInt(close.pendingSplitBaseUnits);
  const needsClose = close.state === "Open";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cierre del día</h1>
          <p>
            Una vez al día, con la fecha de Venezuela. Aquí se abona lo que cobraste por Pago Móvil o
            efectivo.
          </p>
        </div>
        <span className="pill">Fecha de hoy: {formatBusinessDate(close.businessDate)}</span>
      </div>

      {close.overdue ? (
        <p className="notice notice-alert">
          Tu línea está pausada porque quedó un cierre pendiente. Aún puedes pagar lo que debes;
          cuando estés al día, el oficial la reactiva.
        </p>
      ) : needsClose && pending > 0n ? (
        <p className="notice notice-warn">
          Te queda un cierre pendiente de {formatUsdc(close.pendingSplitBaseUnits)} correspondiente a
          lo que cobraste fuera del QR. Ciérralo hoy para no quedar atrasada.
        </p>
      ) : (
        <p className="notice notice-ok">
          Estás al día. El cierre de hoy ya quedó registrado a tiempo.
        </p>
      )}

      <section className="card" aria-labelledby="resumen">
        <div className="card-head">
          <h2 id="resumen">Resumen del día</h2>
          <span
            className={
              close.state === "Closed"
                ? "pill pill-ok"
                : close.state === "Overdue"
                  ? "pill pill-alert"
                  : "pill pill-warn"
            }
          >
            {close.state === "Closed" ? "Cerrado" : close.state === "Overdue" ? "Atrasado" : "Abierto"}
          </span>
        </div>
        <dl className="kv">
          <dt>Fecha del cierre</dt>
          <dd>{formatBusinessDate(close.businessDate)} (hora de Caracas)</dd>
          <dt>Ventas declaradas (Pago Móvil / efectivo)</dt>
          <dd>{formatUsdc(close.declaredCashBaseUnits)}</dd>
          <dt>Parte que le toca al Pact</dt>
          <dd>{formatUsdc(close.pendingSplitBaseUnits)}</dd>
          <dt>Te queda por devolver</dt>
          <dd>{formatUsdc(detail?.outstandingBaseUnits ?? "0")}</dd>
        </dl>

        <div style={{ marginTop: "var(--space-4)" }}>
          <ActionButton
            audience="borrower"
            action={{ type: "daily-close" }}
            disabled={!needsClose}
            disabledReason="El cierre de hoy ya está hecho."
          >
            Cerrar el día
          </ActionButton>
        </div>

        <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
          Si te atrasas, tu línea se pausa: no podrás pedir un Pact nuevo, pero siempre podrás pagar
          lo que debes. El oficial la reactiva cuando estés al día.
        </p>
      </section>

      <div className="disclosure">
        Cifras de prueba del piloto, en dólares digitales de prueba. La fecha del día se calcula en
        hora de Venezuela (UTC-4, sin horario de verano).
      </div>
    </>
  );
}
