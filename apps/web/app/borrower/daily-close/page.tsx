/**
 * /borrower/daily-close — close the day (spec 004 §3.1 B5).
 *
 * One Caracas business date, one close, one honest amber state while a Pago
 * Móvil share is still pending. No weekly close on screen.
 */

import { DailyClosePanel } from "./daily-close-panel";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { formatBusinessDate } from "../../../lib/chain/format";

export const metadata = {
  title: "Cierre del día — Fiapact",
};

export default async function BorrowerDailyClosePage() {
  const adapter = getChainAdapter();
  const [close, pacts] = await Promise.all([adapter.getDailyClose(), adapter.listPacts()]);
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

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
        <span className="pill">Hoy: {formatBusinessDate(close.businessDate)}</span>
      </div>

      <DailyClosePanel close={close} outstandingBaseUnits={detail?.outstandingBaseUnits ?? "0"} />
    </>
  );
}
