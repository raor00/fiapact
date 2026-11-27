/**
 * Daily close — stub.
 *
 * One business day in America/Caracas (UTC-4, fixed offset).
 *   open     -> accumulating Pago Movil + cash pending amounts
 *   settled  -> merchant settled the pending total; funder share routed
 *   overdue  -> the day ended unsettled; an officer may call freeze_line
 *
 * TODO(merchant): sum pending sales for today, show one number, settle via
 * `daily_close`, and show the overdue state honestly when it happens.
 */
export default function DailyClosePage() {
  return (
    <main>
      <h1>Close the day (skeleton)</h1>
      <p>Pending today: TODO (sum of Pago Movil + cash sales, America/Caracas)</p>
      <p>State: TODO (open | settled | overdue)</p>
      <button disabled>Settle (TODO)</button>
      <p>
        If the close is not settled, the line freezes: no new Pacts and no level
        upgrade until it is settled or an officer intervenes.
      </p>
    </main>
  );
}
