/**
 * The level ladder as data (spec 011 §4 A and §4 C).
 *
 * One model feeds three surfaces: Carmen's plain-Spanish ladder, the underwriting
 * analysis on `/profile`, and the local rule simulator. Nothing here computes a
 * level of its own — the program does that in `evaluate_pact`; this module only
 * *displays* the caps it reads and reproduces the deterministic transition rules
 * so a judge can watch a projection diverge from the account.
 *
 * Money rule: caps are u64 base units carried as decimal strings. The design
 * values below are the pilot's own (100 / 250 / 500 US$ per Pact). Levels 4 and 5
 * have no agreed figure, so they stay `null` and every surface must say "por
 * definir" instead of inventing a number.
 */

import type { ClusterName, MerchantProfileCounters } from "../chain/types";

/** Pilot design values, index = level. `null` = no agreed figure (TBD). */
export const DESIGN_LEVEL_CAP_BASE_UNITS: readonly (string | null)[] = [
  "0",
  "100000000", // US$100
  "250000000", // US$250
  "500000000", // US$500
  null, // Nivel 4: por definir
  null, // Nivel 5: por definir
];

/** The cap the program repeats for levels 4 and 5 today (Config.level_limits). */
export const PILOT_REPEATED_CAP_BASE_UNITS = "500000000";

export const MAX_DESIGN_LEVEL = 5;

export type LineState = "activa" | "congelada" | "bloqueada";

export type LevelProfile = {
  /** `live` only when the numbers came from a decoded cluster account. */
  source: "live" | "fixture";
  cluster: ClusterName;
  programId: string;
  /** `MerchantProfile` address, base58. */
  profileAddress: string | null;
  /** Label for the borrower; never an identity claim. */
  ownerLabel: string | null;
  level: number;
  limitBaseUnits: string;
  counters: MerchantProfileCounters;
  /** `Config.level_limits` when the config account was read. */
  levelLimitsBaseUnits: string[] | null;
  configAddress: string | null;
};

export function lineStateOf(profile: Pick<LevelProfile, "counters">): LineState {
  if (profile.counters.locked) return "bloqueada";
  if (profile.counters.frozen) return "congelada";
  return "activa";
}

/**
 * The cap for a level: `Config.level_limits[level]` when the config was read,
 * the pilot design value otherwise. Levels 4–5 stay unresolved (`null`) when the
 * config is unavailable, so no surface can print a cap nobody agreed on.
 */
export function capForLevel(level: number, limits: string[] | null): string | null {
  if (limits && limits[level] !== undefined) return limits[level];
  return DESIGN_LEVEL_CAP_BASE_UNITS[level] ?? null;
}

export type RungState = "done" | "active" | "locked" | "undefined";

export function rungStateFor(level: number, rungLevel: number): RungState {
  if (rungLevel < level) return "done";
  if (rungLevel === level) return "active";
  return rungLevel > MAX_DESIGN_LEVEL ? "undefined" : "locked";
}

/* ------------------------------------------------------------- simulator --- */

/**
 * The three deterministic transitions of `evaluate_pact`, as a projection. These
 * are the rules the program enforces, not a score: nothing here is inferred or
 * weighted, and every outcome is labelled PILOTO because the account is not
 * touched.
 */
export type RuleScenario = "on-time-payment" | "late-close" | "default";

export type RuleOutcome = {
  scenario: RuleScenario;
  before: { level: number; limitBaseUnits: string; lineState: LineState };
  after: { level: number; limitBaseUnits: string | null; lineState: LineState };
  headline: string;
  detail: string;
  /** A projection always differs from the account: it is the point of the beat. */
  diverges: boolean;
};

export function simulateRuleOutcome(profile: LevelProfile, scenario: RuleScenario): RuleOutcome {
  const before = {
    level: profile.level,
    limitBaseUnits: profile.limitBaseUnits,
    lineState: lineStateOf(profile),
  };
  const limits = profile.levelLimitsBaseUnits;

  if (scenario === "on-time-payment") {
    // Case B of `evaluate_pact`: needs a confirmed delivery, no late close and no
    // lost dispute; a frozen or locked line does not advance in the same pass.
    const blocked = profile.counters.frozen || profile.counters.locked;
    const nextLevel = blocked ? profile.level : Math.min(MAX_DESIGN_LEVEL, profile.level + 1);
    const nextCap = capForLevel(nextLevel, limits);
    return {
      scenario,
      before,
      after: {
        level: nextLevel,
        limitBaseUnits: nextCap,
        lineState: blocked ? before.lineState : "activa",
      },
      headline: blocked
        ? `Nivel ${profile.level} → Nivel ${profile.level} · la línea está ${before.lineState}`
        : `Nivel ${profile.level} → Nivel ${nextLevel}`,
      detail: blocked
        ? "Con la línea congelada o bloqueada, el programa no sube el nivel aunque el Pact se pague: primero se reactiva."
        : "Un Pact pagado a tiempo, con entrega confirmada y sin disputas perdidas, sube el nivel en uno y el tope pasa al del nivel nuevo.",
      diverges: nextLevel !== profile.level || nextCap !== profile.limitBaseUnits,
    };
  }

  if (scenario === "late-close") {
    // Case A: an overdue close freezes the line and increments late_payments. It
    // does not lower the level, and payments keep working.
    return {
      scenario,
      before,
      after: { level: profile.level, limitBaseUnits: profile.limitBaseUnits, lineState: "congelada" },
      headline: `Nivel ${profile.level} · línea congelada`,
      detail:
        "Un cierre del día pendiente congela la línea: no se sube de nivel, no se abren Pacts nuevos, y los pagos de las ventas siguen habilitados.",
      diverges: before.lineState !== "congelada",
    };
  }

  // Case C is `PactDefaulted`: one level down, line locked.
  const nextLevel = Math.max(0, profile.level - 1);
  const nextCap = capForLevel(nextLevel, limits);
  return {
    scenario,
    before,
    after: { level: nextLevel, limitBaseUnits: nextCap, lineState: "bloqueada" },
    headline: `Nivel ${profile.level} → Nivel ${nextLevel} · línea bloqueada`,
    detail:
      "Un incumplimiento baja el nivel en uno y bloquea la línea hasta que un oficial la reactive.",
    diverges: nextLevel !== profile.level || before.lineState !== "bloqueada",
  };
}

/* --------------------------------------------------------- fixture sample --- */

const FIXTURE_COUNTERS: MerchantProfileCounters = {
  onTimePayments: 1,
  latePayments: 0,
  closedPacts: 1,
  defaults: 0,
  confirmedDeliveries: 1,
  disputesOpened: 0,
  disputesLost: 0,
  poCount: 2,
  frozen: false,
  locked: false,
  kycAttested: true,
  tier: 1,
  verification: "kyb",
  verificationHashHex: "bodega-de-carmen-persona-ficticia-del-piloto-000000",
  historyHashHex: "historial-de-prueba-ficticio-del-piloto-000000000000000000",
  expiresAtUnix: 0,
  incomeSourceLabel: "Historial de ventas del punto de venta",
  attestedIncomeBaseUnits: "0",
  kind: "Merchant",
};

/**
 * The labelled `PILOTO - LECTURA DEL FIXTURE` snapshot. It exists so the CTA still
 * answers when devnet rate-limits a judge, and it is never presented as a cluster
 * reading: the caller stamps the source pill from `profile.source`.
 */
export function fixtureLevelProfile(input: {
  cluster: ClusterName;
  programId: string;
}): LevelProfile {
  return {
    source: "fixture",
    cluster: input.cluster,
    programId: input.programId,
    profileAddress: null,
    ownerLabel: "Bodega de Carmen · persona ficticia del piloto",
    level: 2,
    limitBaseUnits: "250000000",
    counters: FIXTURE_COUNTERS,
    levelLimitsBaseUnits: [
      "0",
      "100000000",
      "250000000",
      "500000000",
      "500000000",
      "500000000",
    ],
    configAddress: null,
  };
}
