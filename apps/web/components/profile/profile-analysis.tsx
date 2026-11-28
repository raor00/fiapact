/**
 * "Análisis de perfil y nivel" — the underwriting breakdown on `/profile`
 * (spec 011 §4 B).
 *
 * Server component on purpose: every figure here was already read by the adapter,
 * so the panel renders finished text and the browser never computes a level. Each
 * row names the account field it prints, the effect the program applies to it, and
 * the proof a reader can open on the explorer — or the honest statement that this
 * mode has no chain proof to offer.
 *
 * No factor is inferred: a value the adapter could not read renders as "sin dato",
 * never as a zero.
 */

import {
  DESIGN_LEVEL_CAP_BASE_UNITS,
  MAX_DESIGN_LEVEL,
  PILOT_REPEATED_CAP_BASE_UNITS,
} from "../../lib/profile-level/rules";
import { formatUsdc } from "../../lib/chain/format";
import { PILOT_LC } from "../../lib/honesty-labels";
import type { ClusterInfo, ProfileAnalysisView } from "../../lib/chain/types";
import p from "./profile.module.css";

const LINE_TONE: Record<ProfileAnalysisView["lineState"], "ok" | "warn" | "alert"> = {
  activa: "ok",
  congelada: "warn",
  bloqueada: "alert",
};

const LINE_LABEL: Record<ProfileAnalysisView["lineState"], string> = {
  activa: "Línea activa",
  congelada: "Línea congelada",
  bloqueada: "Línea bloqueada",
};

/** `Nota de transparencia` on what the events can and cannot prove (spec 011 §11). */
const TRANSPARENCY_NOTES = [
  "Cierre atrasado: el evento DayClosed sí publica on_time, así que un cierre tardío también se ve en los eventos; el contador se lee además directo de la cuenta MerchantProfile, como segunda fuente independiente.",
  "Evaluación: el evento PactEvaluated no publica eligible, así que la elegibilidad se reconstruye desde la liberación por confirmación, el cierre a tiempo y las disputas perdidas. No se copia de un campo que no existe.",
  "Atestación: la verificación de identidad y sanciones la resuelve el piloto y está rotulada; lo que se guarda es una referencia salteada, nunca el documento.",
];

function CapRow({
  level,
  capBaseUnits,
  active,
  designValue,
}: {
  level: number;
  capBaseUnits: string | null;
  active: boolean;
  designValue: boolean;
}) {
  let value: string;
  if (capBaseUnits === null) {
    value = "Por definir (TBD)";
  } else if (designValue && level >= 4) {
    value = `${formatUsdc(capBaseUnits)} · el piloto repite el tope del Nivel 3; condiciones por definir`;
  } else if (designValue && level >= 1) {
    value = `${formatUsdc(capBaseUnits)} · valor de diseño`;
  } else {
    value = formatUsdc(capBaseUnits);
  }

  return (
    <tr data-active={active ? "true" : "false"}>
      <td>Nivel {level}</td>
      <td>{value}</td>
      <td>{active ? "Nivel actual del comercio" : "—"}</td>
    </tr>
  );
}

export function ProfileAnalysis({
  analysis,
  cluster,
}: {
  analysis: ProfileAnalysisView;
  cluster: ClusterInfo;
}) {
  const limits = analysis.levelLimitsBaseUnits;
  const designValue = limits === null;

  return (
    <div className={p.page}>
      <section className={p.headerCard} aria-labelledby="perfil-cabecera">
        <div className={p.headerTop}>
          <div>
            <h2 className={p.headerTitle} id="perfil-cabecera">
              {analysis.borrowerLabel}
            </h2>
            <p className={p.headerLabel}>
              {analysis.kindLabel} · {analysis.personaNote}
            </p>
            <div className={p.pillRow} style={{ marginTop: "var(--space-3)" }}>
              <span className="pill">Nivel {analysis.level}</span>
              <span className="pill">
                Tope por Pact {formatUsdc(analysis.limitBaseUnits)} · valor de diseño
              </span>
              <span className={p.linePill} data-tone={LINE_TONE[analysis.lineState]}>
                {LINE_LABEL[analysis.lineState]}
              </span>
            </div>
          </div>
          <div className={p.pillRow}>
            {analysis.profileHref ? (
              <a
                className="button ghost"
                href={analysis.profileHref}
                target="_blank"
                rel="noreferrer"
              >
                Ver la cuenta del comercio
              </a>
            ) : (
              <span className={p.badge} data-tone="sim">
                Cuenta sin enlace en este modo
              </span>
            )}
          </div>
        </div>

        <p className={`${p.sectionLede} tiny`} style={{ marginTop: "var(--space-4)" }}>
          {analysis.screeningLabel}
        </p>
      </section>

      <section className={p.section} aria-labelledby="factores">
        <div className={p.sectionHead}>
          <div>
            <h2 className={p.sectionTitle} id="factores">
              Entradas que deciden el nivel
            </h2>
            <p className={p.sectionLede}>
              Cada fila nombra el campo de la cuenta del comercio, el efecto que el programa le
              aplica y el comprobante que cualquiera puede abrir.
            </p>
          </div>
          <span className="pill pill-accent">Screening · {PILOT_LC}</span>
        </div>

        <div className="table-wrap">
          <table className={p.factorTable}>
            <thead>
              <tr>
                <th scope="col">Factor</th>
                <th scope="col">Valor actual</th>
                <th scope="col">Efecto en el nivel</th>
                <th scope="col">Comprobante en cadena</th>
              </tr>
            </thead>
            <tbody>
              {analysis.factors.map((factor) => (
                <tr key={factor.id}>
                  <td className={p.factorName}>
                    <strong>{factor.label}</strong>
                    <span>{factor.id}</span>
                  </td>
                  <td className={p.factorValue} data-tone={factor.tone}>
                    {factor.value}
                  </td>
                  <td className={p.factorEffect}>{factor.effect}</td>
                  <td className={p.factorProof}>
                    {factor.proofHref ? (
                      <a href={factor.proofHref} target="_blank" rel="noreferrer">
                        {factor.proofLabel}
                      </a>
                    ) : (
                      <span>{factor.proofLabel}</span>
                    )}
                    {factor.proofNote ? <span>{factor.proofNote}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={p.disclosure}>
          <strong>Notas de transparencia</strong>
          <ul>
            {TRANSPARENCY_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={p.section} aria-labelledby="topes">
        <div className={p.sectionHead}>
          <div>
            <h2 className={p.sectionTitle} id="topes">
              Escala de topes
            </h2>
            <p className={p.sectionLede}>
              {designValue
                ? "Valores de diseño del piloto. El tope real de cada nivel vive en la configuración del programa y se contrasta en la verificación de abajo."
                : "Leído de Config.levelLimits, la configuración del programa. El Nivel 4 y el 5 repiten el tope del Nivel 3 mientras sus condiciones están por definir."}
            </p>
          </div>
          {analysis.configHref ? (
            <a className="button ghost" href={analysis.configHref} target="_blank" rel="noreferrer">
              Ver la configuración
            </a>
          ) : (
            <span className={p.badge} data-tone="sim">
              Valores de diseño
            </span>
          )}
        </div>

        <div className="table-wrap">
          <table className={p.capTable}>
            <thead>
              <tr>
                <th scope="col">Nivel</th>
                <th scope="col">Tope por Pact</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: MAX_DESIGN_LEVEL + 1 }, (_, level) => {
                const cap = designValue
                  ? level >= 4
                    ? PILOT_REPEATED_CAP_BASE_UNITS
                    : (DESIGN_LEVEL_CAP_BASE_UNITS[level] ?? null)
                  : (limits?.[level] ?? null);
                return (
                  <CapRow
                    key={level}
                    level={level}
                    capBaseUnits={cap}
                    active={level === analysis.level}
                    designValue={designValue}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Los montos son dólares digitales de prueba en {cluster.cluster}. Nada de esta tabla es una
          oferta comercial: son los topes que el programa aplica en el piloto.
        </p>
      </section>

      {/* Explorer caveat: a localnet link only answers while the validator runs. */}
      <p className="tiny muted" style={{ margin: 0 }}>
        Enlaces al explorador para {cluster.cluster === "devnet" ? "devnet" : "el validador local"}:{" "}
        {cluster.rpcUrl.replace(/^https?:\/\//, "")}
        {cluster.cluster === "localnet"
          ? " (solo responden con el validador corriendo)."
          : "."}
      </p>
    </div>
  );
}
