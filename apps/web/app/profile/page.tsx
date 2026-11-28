/**
 * /profile — "Análisis de perfil y nivel" (spec 011 §4 B and §4 C).
 *
 * Server route: it reads the borrower profile and the program events through the
 * adapter, turns them into the underwriting table, and mounts the browser-direct
 * verifier. Nothing here talks to an RPC the adapter did not read, and nothing
 * invents a figure: a counter the adapter could not read renders as "sin dato".
 *
 * The proof links are cluster-aware, so a localnet demo links to the local
 * validator and a devnet demo to devnet, with no second configuration.
 */

import Link from "next/link";
import { OpsShell } from "../../components/site-shell";
import { LevelVerifier } from "../../components/profile/level-verifier";
import { ProfileAnalysis } from "../../components/profile/profile-analysis";
import { getChainAdapter } from "../../lib/chain/adapter";
import { getConfig } from "../../lib/chain/cluster";
import { explorerAddressUrl, explorerTxUrl, clusterLabel } from "../../lib/chain/explorer";
import { PILOT_MODE } from "../../lib/honesty-labels";
import { formatUsdc, truncateRef } from "../../lib/chain/format";
import { deriveConfigAddress } from "../../lib/profile-level/pda";
import type {
  AuditEvent,
  BorrowerProfileView,
  ClusterInfo,
  ProfileAnalysisFactor,
  ProfileAnalysisView,
} from "../../lib/chain/types";

export const metadata = {
  title: "Análisis de perfil y nivel — Fiapact",
  description: `Cada entrada que decide el nivel del comercio, con su comprobante en la cadena. ${PILOT_MODE}.`,
};

type VerifierSeeds = {
  defaultAccount: string;
  accountHint: string;
};

/**
 * Which account the verifier pre-fills. In live mode the adapter already read the
 * account, so the answer is exact. In fixture mode this screen genuinely does not
 * know it, and says so instead of pasting a fixture key that would never resolve.
 */
function verifierSeeds(profile: BorrowerProfileView, offline: boolean): VerifierSeeds {
  const fromEnv = (
    globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env?.NEXT_PUBLIC_FIAPACT_DEMO_MERCHANT?.trim();

  const known = profile.ownerRef ?? profile.accountRef ?? null;
  if (!offline && known) {
    return {
      defaultAccount: known,
      accountHint: "Cuenta leída del clúster en esta misma pantalla. Podés pegar otra.",
    };
  }
  if (fromEnv) {
    return {
      defaultAccount: fromEnv,
      accountHint: "Cuenta de demostración configurada para este despliegue.",
    };
  }
  return {
    defaultAccount: "",
    accountHint: offline
      ? "Modo fixture: esta pantalla no conoce la cuenta real. Pega la cuenta del comercio para verificar contra el clúster."
      : "Pega la cuenta del comercio o la de su perfil.",
  };
}

function latestByEvent(events: AuditEvent[]): Map<string, AuditEvent> {
  const map = new Map<string, AuditEvent>();
  for (const event of events) {
    const current = map.get(event.event);
    if (!current || event.atUnix > current.atUnix) map.set(event.event, event);
  }
  return map;
}

function proof(
  latest: Map<string, AuditEvent>,
  names: string[],
  cluster: ClusterInfo,
  emptyLabel: string,
): Pick<ProfileAnalysisFactor, "proofLabel" | "proofHref" | "proofNote"> {
  for (const name of names) {
    const event = latest.get(name);
    if (event?.signatureRef) {
      return {
        proofLabel: `${name} · ${truncateRef(event.signatureRef, 8, 8)}`,
        proofHref: explorerTxUrl(event.signatureRef, cluster.cluster, cluster.rpcUrl),
        proofNote: null,
      };
    }
  }
  return { proofLabel: emptyLabel, proofHref: null, proofNote: null };
}

function buildFactors(input: {
  profile: BorrowerProfileView;
  events: AuditEvent[];
  cluster: ClusterInfo;
  accountHref: string | null;
}): ProfileAnalysisFactor[] {
  const counters = input.profile.counters ?? null;
  const latest = latestByEvent(input.events);
  const { cluster } = input;

  if (!counters) {
    return [
      {
        id: "MerchantProfile",
        label: "Perfil del comercio",
        value: "sin dato",
        effect:
          "Esta lectura no devolvió la cuenta del comercio, así que no hay contadores que mostrar. La tabla no rellena ceros.",
        proofLabel: "Sin cuenta leída en este modo",
        proofHref: null,
        proofNote: null,
        tone: "warn",
      },
    ];
  }

  return [
    {
      id: "closed_pacts",
      label: "Pacts pagados completos",
      value: String(counters.closedPacts),
      effect: "Base del historial: cada Pact pagado se evalúa una sola vez.",
      ...proof(latest, ["PactEvaluated"], cluster, "Sin evaluación todavía"),
      tone: "neutral",
    },
    {
      id: "on_time_payments",
      label: "Pagos a tiempo",
      value: String(counters.onTimePayments),
      effect: "Sube un nivel si hubo entrega confirmada y cero disputas perdidas.",
      ...proof(latest, ["LevelChanged", "PactEvaluated"], cluster, "Sin cambio de nivel todavía"),
      tone: counters.onTimePayments > 0 ? "ok" : "neutral",
    },
    {
      id: "confirmed_deliveries",
      label: "Entregas confirmadas",
      value: String(counters.confirmedDeliveries),
      effect: "Requisito obligatorio en pedidos de catálogo: la liberación tiene que venir del tap del comprador.",
      ...proof(latest, ["DeliveryConfirmed", "EscrowReleased"], cluster, "Sin confirmación todavía"),
      tone: counters.confirmedDeliveries > 0 ? "ok" : "neutral",
    },
    {
      id: "late_payments",
      label: "Cierres atrasados",
      value: String(counters.latePayments),
      effect: "Congela la línea e impide subir de nivel hasta que un oficial la reactive.",
      ...proof(latest, ["LineFrozen"], cluster, "Sin cierres atrasados registrados"),
      tone: counters.latePayments > 0 ? "warn" : "neutral",
    },
    {
      id: "disputes_opened / disputes_lost",
      label: "Disputas abiertas y perdidas",
      value: `${counters.disputesOpened} / ${counters.disputesLost}`,
      effect: "Una disputa perdida bloquea la subida de ese Pact.",
      ...proof(latest, ["DisputeResolved", "DisputeOpened"], cluster, "Sin disputas"),
      tone: counters.disputesLost > 0 ? "alert" : "neutral",
    },
    {
      id: "defaults",
      label: "Incumplimientos",
      value: String(counters.defaults),
      effect: "Baja un nivel y bloquea la línea: el comercio no puede abrir Pacts nuevos.",
      ...proof(latest, ["PactDefaulted", "LineLocked"], cluster, "Sin incumplimientos"),
      tone: counters.defaults > 0 ? "alert" : "neutral",
    },
    {
      id: "frozen / locked",
      label: "Estado de la línea",
      value: counters.locked ? "Bloqueada" : counters.frozen ? "Congelada" : "Activa",
      effect:
        "Congelada permite pagar pero frena Pacts nuevos y subidas; bloqueada detiene todo hasta que un oficial la reactive.",
      proofLabel: input.accountHref ? "Ver la cuenta del comercio" : "Sin enlace de cuenta",
      proofHref: input.accountHref,
      proofNote: null,
      tone: counters.locked ? "alert" : counters.frozen ? "warn" : "ok",
    },
    {
      id: "kyc_attested / verification",
      label: "Atestación KYB / KYC",
      value: `${counters.kycAttested ? "Vigente" : "Pendiente"} · ${counters.verification.toUpperCase()} · nivel ${counters.tier}`,
      effect:
        "Habilita operar; vence en hora America/Caracas. Screening · piloto, sin datos personales en cadena.",
      ...proof(latest, ["AttestationIssued"], cluster, "Sin atestación en la ventana leída"),
      proofNote: `referencia salteada: ${truncateRef(counters.verificationHashHex, 10, 6)}`,
      tone: counters.kycAttested ? "ok" : "warn",
    },
    {
      id: "income_source / attested_income",
      label: "Ingreso atestado",
      value: `${counters.incomeSourceLabel} · ${formatUsdc(counters.attestedIncomeBaseUnits)}`,
      effect:
        "Referencia para la propuesta inicial; la confirma un oficial humano. Montos en dólares digitales de prueba.",
      proofLabel: input.accountHref ? "Ver la cuenta del comercio" : "Sin enlace de cuenta",
      proofHref: input.accountHref,
      proofNote: `historial salteado: ${truncateRef(counters.historyHashHex, 10, 6)}`,
      tone: "neutral",
    },
  ];
}

function UnavailableState({ reason }: { reason: string }) {
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Esta lectura no se pudo completar</h2>
      <p className="muted">
        La pantalla no inventa filas para cubrir el hueco: si la fuente falla, el análisis falla con
        ella y lo dice.
      </p>
      <p className="mono tiny">{reason}</p>
      <Link className="button ghost" href="/audit">
        Ir a la auditoría pública
      </Link>
    </div>
  );
}

export default async function ProfilePage() {
  const config = getConfig();
  const adapter = getChainAdapter();
  const offline = config.mode !== "live";

  let payload: { profile: BorrowerProfileView; events: AuditEvent[]; cluster: ClusterInfo } | null =
    null;
  let failure: string | null = null;
  try {
    const [profile, events, cluster] = await Promise.all([
      adapter.getBorrowerProfile(),
      adapter.getAuditEvents(),
      adapter.getClusterInfo(),
    ]);
    payload = { profile, events, cluster };
  } catch (cause) {
    failure = cause instanceof Error ? cause.message : String(cause);
  }

  const seeds = payload
    ? verifierSeeds(payload.profile, offline)
    : {
        defaultAccount: "",
        accountHint: "La lectura del perfil falló: pegá la cuenta del comercio para verificar.",
      };

  let configHref: string | null = null;
  if (payload) {
    try {
      const address = await deriveConfigAddress(config.programId);
      configHref = explorerAddressUrl(address, payload.cluster.cluster, payload.cluster.rpcUrl);
    } catch {
      configHref = null;
    }
  }

  const analysis: ProfileAnalysisView | null = payload
    ? (() => {
        const profile = payload.profile;
        const counters = profile.counters ?? null;
        const accountHref = profile.accountRef
          ? explorerAddressUrl(profile.accountRef, payload.cluster.cluster, payload.cluster.rpcUrl)
          : null;
        return {
          borrowerLabel: profile.businessLabel,
          personaNote: profile.personaNote,
          kindLabel: counters
            ? counters.kind === "Merchant"
              ? "Negocio"
              : counters.kind === "Entrepreneur"
                ? "Emprendimiento"
                : "Persona"
            : "Comercio",
          level: profile.level,
          limitBaseUnits: profile.limitBaseUnits,
          lineState: counters?.locked ? "bloqueada" : counters?.frozen ? "congelada" : "activa",
          counters,
          factors: buildFactors({
            profile,
            events: payload.events,
            cluster: payload.cluster,
            accountHref,
          }),
          // Config.levelLimits is read by the verifier below from the chain itself;
          // this table stays on the pilot's design values and says so.
          levelLimitsBaseUnits: null,
          configHref,
          profileHref: accountHref,
          ownerRef: profile.ownerRef ?? profile.accountRef ?? null,
          screeningLabel:
            `Screening · piloto (sin datos personales en cadena). Cada fila muestra el campo de la cuenta, el efecto que aplica el programa y el comprobante público.`,
        } satisfies ProfileAnalysisView;
      })()
    : null;

  return (
    <OpsShell subtitle="Análisis de perfil y nivel · sin indexador">
      <div className="page-head">
        <div>
          <h1>Análisis de perfil y nivel</h1>
          <p>
            Cada dato que decide el nivel viene del programa en Solana, con su comprobante. Personas
            y comercios ficticios del piloto; montos en dólares digitales de prueba.
          </p>
        </div>
        <span className="pill pill-accent">
          {offline ? "Fixture etiquetado" : "Lectura del clúster"}
        </span>
      </div>

      {analysis && payload ? (
        <>
          <ProfileAnalysis analysis={analysis} cluster={payload.cluster} />
          <p className="tiny muted" style={{ margin: 0 }}>
            {clusterLabel(payload.cluster.cluster, payload.cluster.rpcUrl)} · programa{" "}
            <span className="mono">{config.programId}</span>
          </p>
          <LevelVerifier
            cluster={config.cluster}
            programId={config.programId}
            defaultRpcUrl={config.rpcUrl}
            defaultAccount={seeds.defaultAccount}
            accountHint={seeds.accountHint}
          />
          <p className="tiny muted" style={{ margin: 0 }}>
            La verificación de arriba corre en tu navegador contra el endpoint que elijas. Esta
            página no tiene ni una llamada a un backend propio: si el clúster no responde, lo dice y
            no muestra un veredicto.
          </p>
        </>
      ) : (
        <UnavailableState reason={failure ?? "Motivo no informado por el adaptador."} />
      )}
    </OpsShell>
  );
}
