"use client";

/**
 * "Verificar nivel" — the zero-backend, browser-direct proof (spec 011 §4 C).
 *
 * What a judge watches: this component calls a public RPC **from their browser**
 * (`window.fetch`, straight JSON-RPC), decodes the bytes, rebuilds the level from
 * the program's own events and prints `COINCIDE` or `NO COINCIDE`. There is no
 * `/api/*` call anywhere in this path, and DevTools → Network is supposed to show
 * exactly that.
 *
 * Three rules the component refuses to break:
 *  1. mainnet is refused before any byte leaves the browser;
 *  2. an unreachable endpoint, an empty account or a missing profile prints an
 *     honest "No se pudo verificar: …" — never a green pill;
 *  3. the fixture snapshot is always stamped `PILOTO · LECTURA DEL FIXTURE`, and a
 *     local rule projection is always stamped `PILOTO · SOLO EN TU NAVEGADOR`.
 */

import { useMemo, useState } from "react";
import type { ClusterName } from "../../lib/chain/types";
import { MAINNET_REFUSAL, normalizeRpcUrl } from "../../lib/profile-level/browser-rpc";
import {
  simulateRuleOutcome,
  type LevelProfile,
  type RuleOutcome,
  type RuleScenario,
} from "../../lib/profile-level/rules";
import {
  verifyLevel,
  verifyLevelFromFixture,
  verdictOf,
  type LevelVerification,
} from "../../lib/profile-level/verify-level";
import { formatUsdc } from "../../lib/chain/format";
import { PILOT, PILOT_LC, PILOT_UPPER } from "../../lib/honesty-labels";
import p from "./profile.module.css";

type Props = {
  cluster: ClusterName;
  programId: string;
  /** Cluster-correct default: devnet on devnet, the local validator on localnet. */
  defaultRpcUrl: string;
  /** Owner or profile key the app already knows; empty when it knows none. */
  defaultAccount: string;
  /** One line explaining where `defaultAccount` came from, or why it is empty. */
  accountHint: string;
};

type Phase = "idle" | "running";

const CLUSTER_UPPER: Record<ClusterName, string> = { devnet: "DEVNET", localnet: "LOCALNET" };

function chipTone(ok: boolean | null, simulated: boolean): "ok" | "alert" | "warn" | "unknown" {
  if (simulated) return ok === false ? "alert" : "warn";
  if (ok === null) return "unknown";
  return ok ? "ok" : "alert";
}

function chipLabel(proof: LevelVerification["proofs"][number], simulated: boolean): string {
  if (proof.ok === null) return "SIN VEREDICTO";
  if (simulated) return proof.ok ? `${PILOT_UPPER} · COINCIDE` : `${PILOT_UPPER} · NO COINCIDE`;
  if (proof.id === "level-replay") {
    return proof.ok ? "COINCIDE · NIVEL VERIFICADO" : "NO COINCIDE · NIVEL NO COINCIDE";
  }
  return proof.ok ? "COINCIDE" : "NO COINCIDE";
}

export function LevelVerifier({
  cluster,
  programId,
  defaultRpcUrl,
  defaultAccount,
  accountHint,
}: Props) {
  const [rpcUrl, setRpcUrl] = useState(defaultRpcUrl);
  const [account, setAccount] = useState(defaultAccount);
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<LevelVerification | null>(null);
  const [scenario, setScenario] = useState<{ key: RuleScenario; outcome: RuleOutcome } | null>(null);
  const [copied, setCopied] = useState(false);

  const clusterLabel = cluster === "devnet" ? "devnet" : "localnet";
  /** Ops-surface prose, cluster-aware so nothing claims devnet on a local run. */
  const clusterPhrase = cluster === "devnet" ? "Solana devnet" : "tu validador local";

  /** Client-side guard: a mainnet URL never reaches `fetch`. */
  const refusal = useMemo(() => {
    if (/mainnet/i.test(rpcUrl)) return MAINNET_REFUSAL;
    try {
      normalizeRpcUrl(rpcUrl);
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : String(cause);
    }
  }, [rpcUrl]);

  const simulated = result?.source === "fixture";
  const verdict = result ? verdictOf(result) : null;
  const profile: LevelProfile | null = result?.profile ?? null;

  async function runLive() {
    if (refusal) return;
    setPhase("running");
    setScenario(null);
    try {
      const next = await verifyLevel({ rpcUrl, programId, cluster, accountInput: account });
      // A visible trace for anyone watching DevTools: this ran in this tab.
      console.info(
        `[fiapact] verificación directa desde el navegador · ${next.rpcUrl || rpcUrl} · ${next.elapsedMs} ms · cero llamadas a backend`,
      );
      setResult(next);
    } finally {
      setPhase("idle");
    }
  }

  function runFixture() {
    setScenario(null);
    setResult(verifyLevelFromFixture({ cluster, programId }));
  }

  function simulate(key: RuleScenario) {
    if (!profile) return;
    setScenario({ key, outcome: simulateRuleOutcome(profile, key) });
  }

  async function copyCurl() {
    if (!result?.curlCommand) return;
    try {
      await navigator.clipboard.writeText(result.curlCommand);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const verdictCopy = (() => {
    if (!result) return null;
    if (result.error) {
      return { tone: "alert" as const, label: "SIN VEREDICTO", detail: result.error };
    }
    if (verdict === "coincide") {
      return {
        tone: simulated ? ("warn" as const) : ("ok" as const),
        label: simulated ? `${PILOT_UPPER} · COINCIDE` : "COINCIDE · NIVEL VERIFICADO",
        detail: simulated
          ? "Los datos del fixture cuadran consigo mismos. Esto no es una lectura del clúster."
          : "Las pruebas pasaron sobre bytes leídos del clúster en este navegador.",
      };
    }
    if (verdict === "no-coincide") {
      return {
        tone: "alert" as const,
        label: "NO COINCIDE · NIVEL NO COINCIDE",
        detail: "Al menos una prueba falló sobre los datos leídos. El detalle dice cuál.",
      };
    }
    return {
      tone: "warn" as const,
      label: "SIN VEREDICTO",
      detail:
        "Hay una prueba que no se pudo evaluar con lo leído (por ejemplo, sin cuenta Config o sin pedido en la ventana). No se marca como verificado.",
    };
  })();

  return (
    <section className={p.verifier} id="verificar-nivel" aria-labelledby="verificar-titulo">
      <div className={p.verifierHead}>
        <div>
          <h2 className={p.sectionTitle} id="verificar-titulo">
            Verificar nivel directo en {clusterLabel}
          </h2>
          <p className={p.sectionLede}>
            Tu propio navegador consulta {clusterPhrase} sin pasar por ningún servidor ni indexador,
            decodifica la cuenta y reconstruye el nivel desde los eventos.
          </p>
        </div>
        <span className={p.badge} data-tone="sim">
          Cero llamadas a backend
        </span>
      </div>

      <div className={p.controls}>
        <div className={p.control}>
          <label htmlFor="rpc-url">Endpoint RPC</label>
          <input
            id="rpc-url"
            value={rpcUrl}
            spellCheck={false}
            aria-invalid={refusal !== null}
            onChange={(event) => setRpcUrl(event.target.value)}
          />
          <span className={p.controlHint}>
            {refusal ?? "Se consulta directo desde tu navegador con fetch."}
          </span>
        </div>

        <div className={p.control}>
          <label htmlFor="program-id">Programa</label>
          <input id="program-id" value={programId} readOnly spellCheck={false} />
          <span className={p.controlHint}>Identificador del programa en el clúster.</span>
        </div>

        <div className={p.control}>
          <label htmlFor="merchant-account">Cuenta del comercio</label>
          <input
            id="merchant-account"
            value={account}
            spellCheck={false}
            placeholder="Pega la cuenta del comercio o de su perfil"
            onChange={(event) => setAccount(event.target.value)}
          />
          <span className={p.controlHint}>{accountHint}</span>
        </div>
      </div>

      <div className={p.ctaRow}>
        <button
          type="button"
          className="accent"
          onClick={runLive}
          disabled={phase === "running" || refusal !== null}
        >
          {phase === "running" ? "Consultando…" : `Verificar nivel directo en ${clusterLabel}`}
        </button>
        <button type="button" className="ghost" onClick={runFixture} disabled={phase === "running"}>
          Probar con datos del fixture ({PILOT})
        </button>
      </div>

      {result ? (
        <div aria-live="polite">
          <div className={p.ctaRow} style={{ marginTop: "var(--space-4)" }}>
            <span
              className={p.badge}
              data-tone={simulated ? "sim" : result.error ? "alert" : "live"}
            >
              {simulated
                ? `${PILOT_UPPER} · LECTURA DEL FIXTURE`
                : result.error
                  ? "LECTURA FALLIDA · SIN VEREDICTO"
                  : `${CLUSTER_UPPER[result.cluster]} EN VIVO · DIRECTO DESDE TU NAVEGADOR`}
            </span>
            {!simulated && !result.error ? (
              <span className={p.verdictMeta}>
                {result.signaturesSeen} firmas · {result.transactionsRead} transacciones leídas ·{" "}
                {result.eventsDecoded} eventos · {result.elapsedMs} ms · 0 llamadas a backend
                {result.slot !== null ? ` · slot ${result.slot}` : ""}
              </span>
            ) : null}
          </div>

          {verdictCopy ? (
            <div className={p.verdict} data-tone={verdictCopy.tone}>
              <span className={p.verdictLabel}>{verdictCopy.label}</span>
              <span className={p.verdictMeta}>{verdictCopy.detail}</span>
            </div>
          ) : null}

          {result.proofs.length > 0 ? (
            <ul className={p.proofList}>
              {result.proofs.map((proof) => (
                <li className={p.proofRow} key={proof.id}>
                  <div className={p.proofTop}>
                    <strong>{proof.label}</strong>
                    <span className={p.proofChip} data-tone={chipTone(proof.ok, simulated)}>
                      {chipLabel(proof, simulated)}
                    </span>
                  </div>
                  <p className={p.proofDetail}>esperado: {proof.expected}</p>
                  <p className={p.proofDetail}>leído: {proof.actual}</p>
                  <p className={p.proofDetail}>{proof.note}</p>
                </li>
              ))}
            </ul>
          ) : null}

          {profile ? (
            <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
              Nivel {profile.level} · tope {formatUsdc(profile.limitBaseUnits)} ·{" "}
              {profile.counters.frozen
                ? "línea congelada"
                : profile.counters.locked
                  ? "línea bloqueada"
                  : "línea activa"}
              {profile.profileAddress ? ` · cuenta ${profile.profileAddress}` : ""}
            </p>
          ) : null}

          {result.replay && result.replay.unobservableChecks.length > 0 ? (
            <div className={p.disclosure}>
              <strong>Lo que los eventos no prueban por sí solos</strong>
              <ul>
                {result.replay.unobservableChecks.map((check) => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.error ? (
            <p className="notice notice-alert" style={{ marginTop: "var(--space-3)" }}>
              {result.error}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* ---------------------------------------------------- simulator --- */}
      <div className={p.simulator}>
        <div className={p.simulatorHead}>
          <h3 className={p.simulatorTitle}>Reglas en tu navegador</h3>
          <span className={p.badge} data-tone="sim">
            {PILOT_UPPER} · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA
          </span>
        </div>
        <p className={p.sectionLede}>
          Aplica una de las tres transiciones que el programa decide al evaluar un Pact y mira cómo
          la proyección se separa de la cuenta real. Nada se envía y nada se firma.
        </p>

        <div className={p.ctaRow}>
          <button
            type="button"
            onClick={() => simulate("on-time-payment")}
            disabled={!profile}
            aria-describedby={!profile ? "probador-sin-lectura" : undefined}
          >
            Simular pago a tiempo
          </button>
          <button
            type="button"
            onClick={() => simulate("late-close")}
            disabled={!profile}
            aria-describedby={!profile ? "probador-sin-lectura" : undefined}
          >
            Simular cierre atrasado
          </button>
          <button
            type="button"
            onClick={() => simulate("default")}
            disabled={!profile}
            aria-describedby={!profile ? "probador-sin-lectura" : undefined}
          >
            Simular incumplimiento
          </button>
          <button type="button" className="ghost" onClick={() => setScenario(null)} disabled={!scenario}>
            Restaurar estado real
          </button>
        </div>

        {!profile ? (
          <p className={p.sectionLede} id="probador-sin-lectura" style={{ margin: 0 }}>
            Primero lee el nivel: la proyección se compara contra la cuenta que acabas de leer. Un
            veredicto de {PILOT_LC} del fixture también sirve, y la comparación se marca como tal.
          </p>
        ) : null}

        {scenario ? (
          <div className={p.simulatorOutcome} aria-live="polite">
            <p className={p.simulatorLine}>
              <strong>{scenario.outcome.headline}</strong>
            </p>
            <p className={p.simulatorLine}>
              Tope:{" "}
              {scenario.outcome.after.limitBaseUnits
                ? `${formatUsdc(scenario.outcome.before.limitBaseUnits)} → ${formatUsdc(scenario.outcome.after.limitBaseUnits)}`
                : `${formatUsdc(scenario.outcome.before.limitBaseUnits)} → por definir`}
              {" · "}
              línea: {scenario.outcome.before.lineState} → {scenario.outcome.after.lineState}
            </p>
            <p className={p.simulatorLine}>{scenario.outcome.detail}</p>
            <div>
              <span
                className={p.proofChip}
                data-tone={scenario.outcome.diverges ? "alert" : "warn"}
              >
                {scenario.outcome.diverges
                  ? simulated
                    ? "NO COINCIDE con los datos del fixture"
                    : `NO COINCIDE con la cuenta real en ${clusterLabel}`
                  : simulated
                    ? "Igual a los datos del fixture para este escenario"
                    : `Igual a la cuenta real en ${clusterLabel} para este escenario`}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* --------------------------------------------------- curl proof --- */}
      {result?.curlCommand ? (
        <div className={p.curlBlock}>
          <div className={p.simulatorHead}>
            <h3 className={p.simulatorTitle}>Verificar sin nuestra web</h3>
            <button type="button" className="ghost" onClick={copyCurl}>
              {copied ? "Comando copiado" : "Copiar comando curl (sin nuestra web)"}
            </button>
          </div>
          <p className={p.sectionLede}>
            La misma cuenta se puede leer sin esta aplicación: el comando pide los bytes de la
            cuenta a la cadena y no depende de nosotros.
          </p>
          <code className={p.curlCode}>{result.curlCommand}</code>
        </div>
      ) : null}
    </section>
  );
}
