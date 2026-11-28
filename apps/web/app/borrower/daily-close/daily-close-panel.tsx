"use client";

/**
 * /borrower/daily-close — close the day (spec 004 §3.1 B5).
 *
 * One Caracas business date, one close, one honest amber state while a Pago
 * Móvil share is still pending. The split bar answers the only question Carmen
 * has: how much of what I collected outside the QR goes back to the Pact, and
 * how much stays with me.
 */

import styles from "../../../components/borrower/borrower.module.css";
import { ActionButton } from "../../../components/action-button";
import { FROZEN_NOTICE } from "../../../lib/borrower-copy";
import { amountAsRatio, formatBusinessDate, formatUsdc } from "../../../lib/chain/format";
import type { DailyCloseView } from "../../../lib/chain/types";

type Props = {
  close: DailyCloseView;
  outstandingBaseUnits: string;
};

const STATE_COPY: Record<DailyCloseView["state"], { label: string; tone: string }> = {
  Closed: { label: "Cerrado", tone: "pill pill-ok" },
  Overdue: { label: "Atrasado", tone: "pill pill-alert" },
  Open: { label: "Abierto", tone: "pill pill-warn" },
};

export function DailyClosePanel({ close, outstandingBaseUnits }: Props) {
  const pending = BigInt(close.pendingSplitBaseUnits);
  const declared = BigInt(close.declaredCashBaseUnits);
  const needsClose = close.state === "Open";
  const pactRatio = amountAsRatio(close.pendingSplitBaseUnits, close.declaredCashBaseUnits);
  const state = STATE_COPY[close.state];

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      {close.overdue ? (
        <p className="notice notice-alert">
          <strong>Tu línea está pausada.</strong> {FROZEN_NOTICE}
        </p>
      ) : needsClose && pending > 0n ? (
        <p className="notice notice-warn">
          <strong>Te queda un cierre pendiente de {formatUsdc(close.pendingSplitBaseUnits)}</strong>{" "}
          correspondiente a lo cobrado fuera del QR. Ciérralo hoy para no quedar atrasada.
        </p>
      ) : (
        <p className="notice notice-ok">
          <strong>Estás al día.</strong> El cierre de hoy ya quedó registrado a tiempo.
        </p>
      )}

      <section className={`card ${styles.enter}`} aria-labelledby="resumen">
        <div className="card-head">
          <h2 id="resumen">Resumen del día</h2>
          <span className={state.tone}>{state.label}</span>
        </div>

        <div className={styles.pillRow} style={{ marginBottom: "var(--space-4)" }}>
          <span className="pill">{formatBusinessDate(close.businessDate)}</span>
          <span className="pill">Hora de Caracas</span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>

        <div
          className={styles.splitBar}
          role="img"
          aria-label={`De lo cobrado fuera del QR, ${formatUsdc(close.pendingSplitBaseUnits)} abona tu Pact y el resto se queda contigo.`}
        >
          <span className={styles.splitPart} data-tone="pact" style={{ transform: `scaleX(${pactRatio})` }} />
        </div>
        <div className={styles.splitLegend}>
          <span>
            <i className={styles.legendSwatch} aria-hidden="true" />
            Abona tu Pact: {formatUsdc(close.pendingSplitBaseUnits)}
          </span>
          <span>
            <i className={`${styles.legendSwatch} ${styles.legendSwatchMine}`} aria-hidden="true" />
            Se queda contigo: {formatUsdc(String(declared - pending > 0n ? declared - pending : 0n))}
          </span>
        </div>

        <dl className="kv" style={{ marginTop: "var(--space-4)" }}>
          <dt>Ventas declaradas (Pago Móvil / efectivo)</dt>
          <dd>{formatUsdc(close.declaredCashBaseUnits)}</dd>
          <dt>Parte que le toca al Pact</dt>
          <dd>{formatUsdc(close.pendingSplitBaseUnits)}</dd>
          <dt>Te queda por devolver</dt>
          <dd>{formatUsdc(outstandingBaseUnits)}</dd>
        </dl>

        <div className={styles.decisionCard} style={{ marginTop: "var(--space-4)" }}>
          <h3 style={{ margin: 0 }}>Cerrar el día</h3>
          <ul className={styles.checklist}>
            <li>
              <span className={styles.checkMark} aria-hidden="true">
                1
              </span>
              <span>
                <strong>Se abona la parte de lo que cobraste fuera del QR.</strong> Es el monto
                marcado arriba en color de señal.
              </span>
            </li>
            <li>
              <span className={styles.checkMark} aria-hidden="true">
                2
              </span>
              <span>
                <strong>Queda registrada la fecha de Venezuela.</strong> Un día, un cierre. No hay
                cierre semanal ni sorpresas después.
              </span>
            </li>
            <li>
              <span className={styles.checkMark} aria-hidden="true">
                3
              </span>
              <span>
                <strong>Si cierras a tiempo, no pasa nada más.</strong> Si te atrasas, tu línea se
                pausa para pedir un Pact nuevo, pero siempre puedes pagar lo que debes.
              </span>
            </li>
          </ul>

          <ActionButton
            audience="borrower"
            action={{ type: "daily-close" }}
            disabled={!needsClose}
            disabledReason="El cierre de hoy ya está hecho."
          >
            Cerrar el día
          </ActionButton>
          <p className={styles.subtle}>
            Si te atrasas, tu línea se pausa: no podrás pedir un Pact nuevo, pero siempre podrás
            pagar lo que debes. El oficial la reactiva cuando estés al día.
          </p>
        </div>

        {declared === 0n ? (
          <p className={styles.emptyState} style={{ marginTop: "var(--space-4)" }}>
            Hoy no registraste ventas por Pago Móvil ni efectivo. Si cobras alguna, anótala en
            «Cobrar venta» y aparece aquí antes del cierre.
          </p>
        ) : null}
      </section>

      <div className="disclosure">
        Cifras de prueba del piloto, en dólares digitales de prueba. La fecha del día se calcula en
        hora de Venezuela (UTC-4, sin horario de verano).
      </div>
    </div>
  );
}
