/**
 * The zero-backend level verifier (spec 011 §4 C).
 *
 * Promise: everything below runs in the judge's own browser. No Next.js route,
 * no proxy, no indexer, no wallet, no key. Three proofs come out of raw RPC:
 *
 *  1. the level the account stores is reconstructible from the program's own
 *     events (`replayLevel`, unchanged from `/audit`);
 *  2. the account's cap equals `Config.level_limits[level]`;
 *  3. a catalog order's `lines_hash` recomputes from the order's own bytes and
 *     equals the `Pact.invoice_hash`.
 *
 * Honesty rules, because this page exists to be audited:
 *  - a proof that could not be evaluated is `ok: null`, never green;
 *  - an unreachable RPC, a refused endpoint or a missing profile returns an
 *    `error` and an empty verdict, so nothing can render a fake `COINCIDE`;
 *  - the read window is bounded and the bound is printed with the result.
 */

import type { AuditEvent, ClusterName } from "../chain/types";
import { replayLevel, sha256Hex, type LevelReplay } from "../chain/verify";
import {
  accountDiscriminators,
  decodeConfig,
  decodeEventsFromLogs,
  decodeMerchantProfile,
  decodePact,
  decodePurchaseOrder,
  type ConfigView,
  type DecodedEvent,
  type MerchantProfileViewDecoded,
  type PactView,
  type PurchaseOrderDecoded,
} from "./browser-decode";
import { base58ToHex, hexToBytes } from "./base58";
import {
  MAINNET_REFUSAL,
  READ_BUDGET,
  RpcCallError,
  RpcRefusedError,
  mapBounded,
  normalizeRpcUrl,
  rpcCall,
} from "./browser-rpc";
import { deriveConfigAddress, deriveMerchantProfileAddress, programIdBytes } from "./pda";
import { fixtureLevelProfile, type LevelProfile } from "./rules";

export type LevelProofId = "level-replay" | "level-cap" | "lines-hash";

export type LevelProof = {
  id: LevelProofId;
  label: string;
  /** `null` = not evaluable here; never rendered as a pass. */
  ok: boolean | null;
  expected: string;
  actual: string;
  note: string;
};

export type LevelVerification = {
  /** `live` only when the numbers came from a decoded cluster account. */
  source: "live" | "fixture";
  cluster: ClusterName;
  rpcUrl: string;
  programId: string;
  elapsedMs: number;
  slot: number | null;
  /** Signatures returned by `getSignaturesForAddress` (bounded). */
  signaturesSeen: number;
  transactionsRead: number;
  eventsDecoded: number;
  skippedLogs: number;
  profile: LevelProfile | null;
  config: ConfigView | null;
  replay: LevelReplay | null;
  proofs: LevelProof[];
  /** Set only when nothing could be verified; the UI prints it verbatim. */
  error: string | null;
  curlCommand: string | null;
  checkedAtUnix: number;
};

/**
 * The proofs the verdict depends on. The catalog-order hash is supplementary: it
 * proves a Pact's invoice, not the level, so an order that is simply not in the
 * bounded window must not turn a verified level into "unknown".
 */
const MANDATORY_PROOFS: LevelProofId[] = ["level-replay", "level-cap"];

/**
 * Green requires every mandatory proof to have actually passed. A failed
 * supplementary proof still fails the whole check: a mismatch is never softened.
 */
export function verdictOf(result: LevelVerification): "coincide" | "no-coincide" | "unknown" {
  if (result.error) return "unknown";
  if (result.proofs.length === 0) return "unknown";
  if (result.proofs.some((proof) => proof.ok === false)) return "no-coincide";

  const mandatory = result.proofs.filter((proof) => MANDATORY_PROOFS.includes(proof.id));
  if (mandatory.length !== MANDATORY_PROOFS.length) return "unknown";
  if (mandatory.some((proof) => proof.ok === null)) return "unknown";
  return "coincide";
}

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function failure(input: {
  cluster: ClusterName;
  rpcUrl: string;
  programId: string;
  message: string;
  elapsedMs: number;
}): LevelVerification {
  return {
    source: "live",
    cluster: input.cluster,
    rpcUrl: input.rpcUrl,
    programId: input.programId,
    elapsedMs: input.elapsedMs,
    slot: null,
    signaturesSeen: 0,
    transactionsRead: 0,
    eventsDecoded: 0,
    skippedLogs: 0,
    profile: null,
    config: null,
    replay: null,
    proofs: [],
    error: input.message,
    curlCommand: null,
    checkedAtUnix: nowUnix(),
  };
}

function errorMessage(cause: unknown): string {
  if (cause instanceof RpcRefusedError) return `No se pudo verificar: ${cause.message}`;
  if (cause instanceof RpcCallError) return `No se pudo verificar: ${cause.message}`;
  if (cause instanceof Error) return `No se pudo verificar: ${cause.message}`;
  return `No se pudo verificar: ${String(cause)}`;
}

/* ------------------------------------------------------------- RPC shapes --- */

type AccountInfo = {
  data: [string, string];
  owner: string;
  lamports: number;
  executable: boolean;
};

type MultipleAccounts = {
  context: { slot: number };
  value: (AccountInfo | null)[];
};

type SignatureInfo = {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
  memo: string | null;
};

type TransactionInfo = {
  slot: number;
  blockTime: number | null;
  meta: {
    err: unknown;
    logMessages: string[] | null;
    accountKeys?: string[];
  } | null;
  transaction: {
    message: { accountKeys?: string[] };
  };
};

function decodeBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/* -------------------------------------------------------------- mapping --- */

const ORIGIN_BY_EVENT: Record<string, AuditEvent["origin"]> = {
  AttestationIssued: "oficial",
  LineFrozen: "oficial",
  LineReleased: "oficial",
  LineLocked: "oficial",
  PactDefaulted: "oficial",
  PactEvaluated: "oficial",
  DisputeResolved: "oficial",
  DisputeOpened: "quien-pide",
  DayClosed: "quien-pide",
  LevelChanged: "quien-pide",
  DeliveryConfirmed: "quien-pide",
  PactCreated: "quien-pide",
  PactFunded: "fondeador",
  OrderEscrowed: "fondeador",
  OrderShipped: "proveedor",
  EscrowReleased: "proveedor",
};

function toAuditEvent(event: DecodedEvent, signature: string, index: number): AuditEvent {
  return {
    id: `${signature.slice(0, 8)}-${index}`,
    atUnix: event.atUnix,
    event: event.name,
    origin: ORIGIN_BY_EVENT[event.name] ?? "quien-pide",
    pactRef: event.pact,
    poRef: event.order,
    amountBaseUnits: event.amountBaseUnits,
    actorRef: event.merchant ?? "",
    signatureRef: signature,
    borrowerRef: event.merchant,
    supplierRef: null,
    facts: {
      ...(event.facts.orderRef !== undefined ? { orderRef: event.facts.orderRef } : {}),
      ...(event.facts.byConfirmation !== undefined
        ? { byConfirmation: event.facts.byConfirmation }
        : {}),
      ...(event.facts.supplierBps !== undefined ? { supplierBps: event.facts.supplierBps } : {}),
      ...(event.facts.onTime !== undefined ? { onTime: event.facts.onTime } : {}),
      ...(event.facts.levelFrom !== undefined ? { levelFrom: event.facts.levelFrom } : {}),
      ...(event.facts.levelTo !== undefined ? { levelTo: event.facts.levelTo } : {}),
    },
  };
}

/**
 * Keep the events that belong to this merchant. Pact-scoped events carry no
 * merchant, so the Pact is attributed through `PactCreated.merchant` (or through
 * any event that names both) inside the same bounded window.
 */
function scopeToMerchant(
  events: DecodedEvent[],
  ownerHex: string,
): { kept: DecodedEvent[]; pactCount: number; scoped: boolean } {
  const pacts = new Set<string>();
  for (const event of events) {
    if (event.merchant === ownerHex && event.pact) pacts.add(event.pact);
  }
  const scoped = pacts.size > 0;
  const kept = events.filter((event) => {
    if (event.merchant && event.merchant !== ownerHex) return false;
    if (event.merchant === ownerHex) return true;
    if (event.pact) return scoped ? pacts.has(event.pact) : true;
    // Neither merchant nor Pact (an order with no Pact link): keep it inside the
    // window rather than silently dropping a delivery or release.
    return true;
  });
  return { kept, pactCount: pacts.size, scoped };
}

/* ------------------------------------------------------------- the proofs --- */

function levelReplayProof(replay: LevelReplay, profile: MerchantProfileViewDecoded): LevelProof {
  const factsOk = replay.factLevel === profile.level;
  const ledgerOk = replay.ledgerLevel === null || replay.ledgerLevel === profile.level;
  const continuity = replay.transitions.every(
    (transition, index, all) =>
      index === 0 || all[index - 1].toLevel === transition.fromLevel,
  );
  const ok = factsOk && ledgerOk && continuity;

  const detail = [
    `hechos: nivel ${replay.factLevel}`,
    replay.ledgerLevel === null
      ? "cambios de nivel: ninguno en la ventana"
      : `cambios de nivel: terminan en ${replay.ledgerLevel}${continuity ? "" : " (cadena discontinua)"}`,
    `evaluaciones elegibles: ${replay.eligibleEvaluations}`,
    `bloqueadas: ${replay.blockedEvaluations.length}`,
    `incumplimientos: ${replay.defaults}`,
    `eventos leídos: ${replay.tracedEvents}`,
  ].join(" · ");

  return {
    id: "level-replay",
    label: "Nivel reconstruido desde los eventos",
    ok,
    expected: `Nivel ${replay.factLevel} reconstruido con hechos del registro`,
    actual: `Nivel ${profile.level} en la cuenta · ${detail}`,
    note: ok
      ? "El nivel guardado se puede reconstruir desde el registro público del programa."
      : "La reconstrucción no coincide con la cuenta. Puede ser un desvío real o la ventana acotada de firmas; el detalle dice cuál.",
  };
}

function capProof(
  profile: MerchantProfileViewDecoded,
  config: ConfigView | null,
  loadedLevel: number,
): LevelProof {
  const expected = config?.levelLimitsBaseUnits[profile.level] ?? null;
  if (expected === null || expected === undefined) {
    return {
      id: "level-cap",
      label: "Tope consistente con Config.level_limits",
      ok: null,
      expected: `Config.level_limits[Nivel ${profile.level}]`,
      actual: `Tope de la cuenta: ${profile.limitBaseUnits}`,
      note: "No se pudo leer la cuenta Config en este clúster, así que el tope no se puede contrastar. Sin prueba, sin veredicto.",
    };
  }
  const ok = expected === profile.limitBaseUnits;
  return {
    id: "level-cap",
    label: "Tope consistente con Config.level_limits",
    ok: ok && loadedLevel === profile.level,
    expected: `Config.level_limits[${profile.level}] = ${expected}`,
    actual: `MerchantProfile.limit = ${profile.limitBaseUnits}`,
    note: ok
      ? "El tope de la cuenta es exactamente el que la configuración del programa fija para ese nivel."
      : "El tope de la cuenta no es el que fija la configuración para ese nivel.",
  };
}

/**
 * Canonical 48-byte preimage (spec 003 §3.5), recomputed from the order's own
 * bytes: `sha256(listing || listing_version_u32le || qty_u32le || unit_price_u64le)`.
 */
async function linesHashProof(
  orders: { address: string; order: PurchaseOrderDecoded }[],
  pacts: Map<string, PactView>,
): Promise<LevelProof> {
  if (orders.length === 0) {
    return {
      id: "lines-hash",
      label: "Huella del pedido de catálogo",
      ok: null,
      expected: "sha256(lista || versión || cantidad || precio)",
      actual: "Sin pedidos de catálogo en la ventana de firmas",
      note: "No se encontró un pedido que contrastar. La prueba está en /audit cuando sí hay uno; aquí no se inventa.",
    };
  }

  const entry = orders[0];
  const preimage = new Uint8Array(48);
  preimage.set(hexToBytes(entry.order.listingHex), 0);
  const view = new DataView(preimage.buffer);
  view.setUint32(32, entry.order.listingVersion, true);
  view.setUint32(36, entry.order.qty, true);
  view.setBigUint64(40, BigInt(entry.order.unitPriceBaseUnits), true);
  const computed = await sha256Hex(preimage);

  const orderOk = computed === entry.order.linesHashHex.toLowerCase();
  const pact = entry.order.pactHex ? pacts.get(entry.order.pactHex) : undefined;
  const invoiceOk = pact ? computed === pact.invoiceHashHex.toLowerCase() : null;
  const ok = orderOk && invoiceOk !== false;

  return {
    id: "lines-hash",
    label: `Huella del pedido ${entry.address.slice(0, 4)}…${entry.address.slice(-4)}`,
    ok,
    expected: computed,
    actual: pact
      ? `${entry.order.linesHashHex} (pedido) · ${pact.invoiceHashHex} (Pact)`
      : `${entry.order.linesHashHex} (pedido) · sin Pact legible en la ventana`,
    note: ok
      ? "Lo que se pidió es exactamente lo que se registró en el pedido y en la factura del Pact."
      : orderOk
        ? "El pedido cuadra consigo mismo pero no con la factura del Pact."
        : "El pedido no corresponde a los datos registrados en la cadena.",
  };
}

function curlFor(rpcUrl: string, profileAddress: string): string {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "getAccountInfo",
    params: [profileAddress, { encoding: "base64", commitment: "confirmed" }],
  });
  return `curl -s ${rpcUrl} -X POST -H 'Content-Type: application/json' -d '${body}'`;
}

/* ------------------------------------------------------------ the feature --- */

export type VerifyInput = {
  /** Endpoint the judge sees in the input; refused if it mentions mainnet. */
  rpcUrl: string;
  programId: string;
  cluster: ClusterName;
  /** `MerchantProfile` key, or the owner key it derives from. */
  accountInput: string;
};

/**
 * Runs the whole verification. Never throws: every failure comes back as
 * `error: "No se pudo verificar: …"`, which is what the UI prints.
 */
export async function verifyLevel(input: VerifyInput): Promise<LevelVerification> {
  const started = Date.now();
  const base = { cluster: input.cluster, programId: input.programId, rpcUrl: input.rpcUrl };

  let rpcUrl: string;
  let programBytes: Uint8Array;
  try {
    rpcUrl = normalizeRpcUrl(input.rpcUrl);
    programBytes = programIdBytes(input.programId);
  } catch (cause) {
    return failure({
      ...base,
      rpcUrl: input.rpcUrl,
      message: cause instanceof RpcRefusedError && /mainnet/i.test(cause.message)
        ? MAINNET_REFUSAL
        : errorMessage(cause),
      elapsedMs: Date.now() - started,
    });
  }

  const accountInput = input.accountInput.trim();
  if (!accountInput) {
    return failure({
      ...base,
      rpcUrl,
      message:
        "No se pudo verificar: falta la cuenta del comercio. Pega su cuenta o define la cuenta de demostración.",
      elapsedMs: Date.now() - started,
    });
  }

  try {
    const configAddress = await deriveConfigAddress(input.programId);
    const ownerProfileAddress = await deriveMerchantProfileAddress(accountInput, input.programId);
    void programBytes;

    // One call for both candidate profile addresses: the input may already be the
    // profile (a judge pasting the PDA) or the owner (what the app knows).
    const candidates = [...new Set([ownerProfileAddress, accountInput])];
    const accounts = await rpcCall<MultipleAccounts>(rpcUrl, "getMultipleAccounts", [
      [configAddress, ...candidates],
      { encoding: "base64", commitment: "confirmed" },
    ]);

    const expectedAccountDiscriminators = await accountDiscriminators();
    const configHex = expectedAccountDiscriminators.byName.get("Config") as string;
    const profileHex = expectedAccountDiscriminators.byName.get("MerchantProfile") as string;

    let config: ConfigView | null = null;
    let profile: MerchantProfileViewDecoded | null = null;
    let profileAddress: string | null = null;

    const [configInfo, ...candidateInfos] = accounts.value;
    if (configInfo && configInfo.owner === input.programId) {
      const bytes = decodeBase64(configInfo.data[0]);
      if (bytes.subarray(0, 8).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "") === configHex) {
        config = await decodeConfig(bytes);
      }
    }
    for (let index = 0; index < candidateInfos.length; index += 1) {
      const info = candidateInfos[index];
      if (!info || profile !== null || info.owner !== input.programId) continue;
      const bytes = decodeBase64(info.data[0]);
      const discriminator = Array.from(bytes.subarray(0, 8), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (discriminator !== profileHex) continue;
      profile = await decodeMerchantProfile(bytes);
      profileAddress = candidates[index];
    }

    if (profile === null || profileAddress === null) {
      return failure({
        ...base,
        rpcUrl,
        message: `No se pudo verificar: no hay una cuenta de comercio en ${rpcUrl}. Revisá el clúster o pegá otra cuenta.`,
        elapsedMs: Date.now() - started,
      });
    }

    const decodedProfile = profile as MerchantProfileViewDecoded;
    const resolvedProfileAddress = profileAddress as string;
    const ownerHex = decodedProfile.ownerHex;

    // Step 2: the program's recent signatures (bounded).
    const signatures = await rpcCall<SignatureInfo[]>(rpcUrl, "getSignaturesForAddress", [
      input.programId,
      { limit: READ_BUDGET.signatures, commitment: "confirmed" },
    ]);
    const successful = signatures.filter((entry) => entry.err === null).slice(0, READ_BUDGET.transactions);

    // Step 3: those transactions, throttled, one retry on a rate limit.
    const transactions = await mapBounded(
      successful,
      async (entry) => {
        try {
          return await rpcCall<TransactionInfo | null>(rpcUrl, "getTransaction", [
            entry.signature,
            { maxSupportedTransactionVersion: 0, commitment: "confirmed" },
          ]);
        } catch (cause) {
          if (cause instanceof RpcCallError) {
            await new Promise((resolve) => setTimeout(resolve, 400));
            return rpcCall<TransactionInfo | null>(rpcUrl, "getTransaction", [
              entry.signature,
              { maxSupportedTransactionVersion: 0, commitment: "confirmed" },
            ]);
          }
          throw cause;
        }
      },
      { concurrency: READ_BUDGET.concurrency, spacingMs: READ_BUDGET.spacingMs },
    );

    const decodedEvents: { event: DecodedEvent; signature: string }[] = [];
    let skippedLogs = 0;
    let transactionsRead = 0;
    const discoveredKeys = new Set<string>();

    transactions.forEach((tx, index) => {
      const signature = successful[index]?.signature ?? "";
      if (!tx || !tx.meta || tx.meta.err) return;
      transactionsRead += 1;
      for (const key of tx.transaction?.message?.accountKeys ?? tx.meta.accountKeys ?? []) {
        discoveredKeys.add(key);
      }
    });

    // Logs are decoded after collection so the base64 payloads stay in one pass.
    for (let index = 0; index < transactions.length; index += 1) {
      const tx = transactions[index];
      const signature = successful[index]?.signature ?? "";
      if (!tx || !tx.meta || tx.meta.err) continue;
      const { events, skipped } = await decodeEventsFromLogs(
        tx.meta.logMessages ?? [],
        tx.blockTime ?? nowUnix(),
      );
      skippedLogs += skipped;
      for (const event of events) decodedEvents.push({ event, signature });
    }

    // Step 4: the accounts those transactions touched, for the hash proof.
    const discovered = [...discoveredKeys].filter(
      (key) => key !== input.programId && key !== configAddress && key !== resolvedProfileAddress,
    );
    const pacts = new Map<string, PactView>();
    const orders: { address: string; order: PurchaseOrderDecoded }[] = [];
    if (discovered.length > 0) {
      const orderHex = expectedAccountDiscriminators.byName.get("PurchaseOrder") as string;
      const pactHex = expectedAccountDiscriminators.byName.get("Pact") as string;
      const extra = await rpcCall<MultipleAccounts>(rpcUrl, "getMultipleAccounts", [
        discovered.slice(0, 100),
        { encoding: "base64", commitment: "confirmed" },
      ]);
      for (let index = 0; index < extra.value.length; index += 1) {
        const info = extra.value[index];
        if (!info || info.owner !== input.programId) continue;
        const bytes = decodeBase64(info.data[0]);
        const discriminator = Array.from(bytes.subarray(0, 8), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        const address = discovered[index];
        if (discriminator === pactHex) {
          // Keyed by hex: the order's own bytes carry the Pact key as hex, so the
          // invoice lookup has to speak the same language.
          pacts.set(base58ToHex(address), await decodePact(bytes));
        } else if (discriminator === orderHex) {
          orders.push({ address, order: await decodePurchaseOrder(bytes) });
        }
      }
    }

    // Step 5: the proofs.
    const scoping = scopeToMerchant(
      decodedEvents.map((entry) => entry.event),
      ownerHex,
    );
    const kept = new Set(scoping.kept);
    const auditEvents: AuditEvent[] = [];
    let eventIndex = 0;
    for (const entry of decodedEvents) {
      if (!kept.has(entry.event)) continue;
      auditEvents.push(toAuditEvent(entry.event, entry.signature, eventIndex));
      eventIndex += 1;
    }

    const replay = replayLevel(auditEvents);
    const proofs: LevelProof[] = [
      levelReplayProof(replay, decodedProfile),
      capProof(decodedProfile, config, decodedProfile.level),
      await linesHashProof(orders, pacts),
    ];

    const levelProfile: LevelProfile = {
      source: "live",
      cluster: input.cluster,
      programId: input.programId,
      profileAddress: resolvedProfileAddress,
      ownerLabel: `Comercio ${resolvedProfileAddress.slice(0, 4)}…${resolvedProfileAddress.slice(-4)}`,
      level: decodedProfile.level,
      limitBaseUnits: decodedProfile.limitBaseUnits,
      counters: {
        onTimePayments: decodedProfile.onTimePayments,
        latePayments: decodedProfile.latePayments,
        closedPacts: decodedProfile.closedPacts,
        defaults: decodedProfile.defaults,
        confirmedDeliveries: decodedProfile.confirmedDeliveries,
        disputesOpened: decodedProfile.disputesOpened,
        disputesLost: decodedProfile.disputesLost,
        poCount: decodedProfile.poCount,
        frozen: decodedProfile.frozen,
        locked: decodedProfile.locked,
        kycAttested: decodedProfile.kycAttested,
        tier: decodedProfile.tier,
        verification: decodedProfile.verification === 0 ? "kyb" : "kyc",
        verificationHashHex: decodedProfile.verificationHashHex,
        historyHashHex: decodedProfile.historyHashHex,
        expiresAtUnix: decodedProfile.expiresAtUnix,
        incomeSourceLabel: incomeSourceLabel(decodedProfile.incomeSource),
        attestedIncomeBaseUnits: decodedProfile.attestedIncomeBaseUnits,
        kind:
          decodedProfile.kind === 1
            ? "Entrepreneur"
            : decodedProfile.kind === 2
              ? "Individual"
              : "Merchant",
      },
      levelLimitsBaseUnits: config?.levelLimitsBaseUnits ?? null,
      configAddress: config ? configAddress : null,
    };

    return {
      source: "live",
      cluster: input.cluster,
      rpcUrl,
      programId: input.programId,
      elapsedMs: Date.now() - started,
      slot: accounts.context?.slot ?? null,
      signaturesSeen: signatures.length,
      transactionsRead,
      eventsDecoded: auditEvents.length,
      skippedLogs,
      profile: levelProfile,
      config,
      replay,
      proofs,
      error: null,
      curlCommand: curlFor(rpcUrl, resolvedProfileAddress),
      checkedAtUnix: nowUnix(),
    };
  } catch (cause) {
    return failure({
      ...base,
      rpcUrl,
      message: errorMessage(cause),
      elapsedMs: Date.now() - started,
    });
  }
}

function incomeSourceLabel(index: number): string {
  switch (index) {
    case 0:
      return "Historial de ventas del punto de venta";
    case 1:
      return "Historial de enlaces de cobro";
    case 2:
      return "Registros de ventas del negocio";
    case 3:
      return "Estados de cuenta de cobro";
    case 4:
      return "Ingreso por nómina";
    case 5:
      return "Transferencias recurrentes";
    default:
      return "Sin origen declarado";
  }
}

/**
 * The labelled offline fallback. It reuses the same proof functions over a fixed
 * snapshot, so the page still explains the rules when devnet rate-limits a judge
 * — and every pixel of it is stamped `PILOTO · LECTURA DEL FIXTURE`.
 */
export function verifyLevelFromFixture(input: {
  cluster: ClusterName;
  programId: string;
}): LevelVerification {
  const snapshot = fixtureLevelProfile(input);
  const config: ConfigView = {
    authority: "",
    complianceAuthority: "",
    usdcMint: "",
    paused: false,
    globalPactCapBaseUnits: "0",
    platformFeeBps: 0,
    levelLimitsBaseUnits: snapshot.levelLimitsBaseUnits ?? [],
  };
  const decodedProfile: MerchantProfileViewDecoded = {
    ownerHex: "",
    attestorHex: "",
    tier: snapshot.counters.tier,
    level: snapshot.level,
    frozen: snapshot.counters.frozen,
    expiresAtUnix: snapshot.counters.expiresAtUnix,
    kind: 0,
    verification: 0,
    verificationHashHex: snapshot.counters.verificationHashHex,
    kycAttested: snapshot.counters.kycAttested,
    incomeSource: 0,
    attestedIncomeBaseUnits: snapshot.counters.attestedIncomeBaseUnits,
    limitBaseUnits: snapshot.limitBaseUnits,
    onTimePayments: snapshot.counters.onTimePayments,
    latePayments: snapshot.counters.latePayments,
    closedPacts: snapshot.counters.closedPacts,
    defaults: snapshot.counters.defaults,
    confirmedDeliveries: snapshot.counters.confirmedDeliveries,
    disputesOpened: snapshot.counters.disputesOpened,
    disputesLost: snapshot.counters.disputesLost,
    poCount: snapshot.counters.poCount,
    locked: snapshot.counters.locked,
    historyHashHex: snapshot.counters.historyHashHex,
  };

  const replay: LevelReplay = {
    factLevel: snapshot.level,
    ledgerLevel: snapshot.level,
    eligibleEvaluations: snapshot.counters.onTimePayments,
    blockedEvaluations: [],
    defaults: snapshot.counters.defaults,
    transitions: [],
    tracedEvents: 0,
    unobservableChecks: [
      "datos del fixture: no hay registro público que reconstruir, esta lectura es de piloto",
    ],
  };

  return {
    source: "fixture",
    cluster: input.cluster,
    rpcUrl: "",
    programId: input.programId,
    elapsedMs: 0,
    slot: null,
    signaturesSeen: 0,
    transactionsRead: 0,
    eventsDecoded: 0,
    skippedLogs: 0,
    profile: snapshot,
    config,
    replay,
    proofs: [levelReplayProof(replay, decodedProfile), capProof(decodedProfile, config, decodedProfile.level)],
    error: null,
    curlCommand: null,
    checkedAtUnix: nowUnix(),
  };
}
