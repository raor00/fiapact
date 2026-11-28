/**
 * LiveAdapter — the live-chain seam (spec 004 §6, WU-6 follow-up).
 *
 * What it really does today:
 *  - reads the configured cluster through the committed `@fiapact/sdk` surface
 *    (account readers + the 32-event decoder) and maps it into the domain types;
 *  - *prepares* the SDK instructions for each action it can fully derive from
 *    on-chain state, and returns them as `unsigned`;
 *  - never signs, never sends, and never claims a confirmed write.
 *
 * Actions that need the caller's own token account (fund, daily close, expire,
 * resolve, reserve deposits, catalog order creation) are refused with a precise
 * reason: there is no connected session in the pilot, so the input genuinely does
 * not exist. They are reported as `rejected`, never silently downgraded.
 *
 * Every read can fall back to the labelled fixture, and the fallback is recorded
 * in the provenance log the screens render.
 */

import type { PurchaseOrderAccount } from "@fiapact/sdk";
import type { ConfigAccount } from "@fiapact/sdk";
import { getConfig } from "../cluster";
import { caracasBusinessDate as sdkBusinessDate } from "@fiapact/sdk";
import {
  FixtureAdapter,
  filterEvents,
  instructionsFor,
  type ChainAdapter,
} from "../adapter-core";
import {
  accountLabel,
  mapOrderState,
  toAuditEvent,
  toBorrowerProfile,
  toDailyClose,
  toInventoryRow,
  toListing,
  toPactDetail,
  toPactSummary,
  toPurchaseOrder,
  toRestockPolicy,
  toSupplierProfile,
} from "./mapping";
import { ProvenanceLog } from "./provenance";
import { LiveSession } from "./session";
import type { LiveContext } from "./sdk";
import { liveContext } from "./sdk";
import type {
  ActionResult,
  AgentActivityItem,
  AuditEvent,
  AuditFilters,
  BorrowerProfileView,
  ChainAction,
  ClusterInfo,
  DailyCloseView,
  FunderProfileView,
  InventoryRow,
  Listing,
  PactDetail,
  PactSummary,
  PreparedInstructionView,
  PurchaseOrderView,
  RestockPolicyView,
  ScreenOnlyPreview,
  SupplierProfileView,
  SurfaceProvenance,
  ProvenanceSurface,
} from "../types";

export class ActionUnavailable extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "ActionUnavailable";
  }
}

export class LiveAdapter implements ChainAdapter {
  readonly mode = "live" as const;
  readonly dataSource = "live" as const;
  readonly disclosure =
    "Modo en vivo: las lecturas vienen del clúster configurado. Las acciones se preparan con el SDK pero no se firman ni se envían: el piloto no tiene firmante conectado.";

  private readonly fixture = new FixtureAdapter();
  private readonly provenance = new ProvenanceLog();

  /* ------------------------------------------------------------ reads --- */

  async getClusterInfo(): Promise<ClusterInfo> {
    const config = getConfig();
    return { cluster: config.cluster, rpcUrl: config.rpcUrl, programId: config.programId };
  }

  async now(): Promise<number> {
    return Math.floor(Date.now() / 1000);
  }

  private session(): Promise<LiveSession> {
    return LiveSession.open();
  }

  /**
   * Run a live read; on any failure (no cluster, missing SDK, decode error) record
   * the reason and serve the labelled fixture instead of crashing the screen.
   */
  private async read<T>(
    surface: ProvenanceSurface,
    live: () => Promise<T>,
    fallback: () => Promise<T>,
    detail: string,
  ): Promise<T> {
    try {
      const value = await live();
      this.provenance.live(surface, detail);
      return value;
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      this.provenance.fallback(surface, reason);
      return fallback();
    }
  }

  async listListings(): Promise<Listing[]> {
    return this.read(
      "catalog",
      async () => {
        const session = await this.session();
        const addresses = session.index.addresses.listings.slice(0, 20);
        const resolved = await Promise.all(addresses.map((address) => session.listing(address)));
        const listings = resolved
          .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
          .filter((entry) => entry.account.active)
          .map((entry) => toListing(entry.account, entry.address));
        if (listings.length === 0) throw new Error("el clúster no tiene publicaciones activas");
        return listings;
      },
      () => this.fixture.listListings(),
      "Publicaciones activas leídas del clúster.",
    );
  }

  async listPacts(): Promise<PactSummary[]> {
    return this.read(
      "pacts",
      async () => {
        const session = await this.session();
        const summaries = await this.summariesFor(session, session.index.addresses.pacts);
        if (summaries.length === 0) throw new Error("el clúster no tiene Pacts en el rango leído");
        return summaries;
      },
      () => this.fixture.listPacts(),
      "Pacts descubiertos por los eventos y leídos de sus cuentas.",
    );
  }

  private async summariesFor(session: LiveSession, addresses: string[]): Promise<PactSummary[]> {
    const config = await session.config();
    const summaries: PactSummary[] = [];
    for (const address of addresses.slice(0, 20)) {
      const pact = await session.pact(address);
      if (!pact) continue;
      const [orders, escrow] = await Promise.all([
        session.ordersByPact(address),
        session.escrow(address),
      ]);
      void escrow;
      const order = orders[0] ?? null;
      const listing = order ? await session.listing(order.account.listing) : null;
      const summary = toPactSummary(
        pact.account,
        address,
        listing
          ? {
              sku: skuOf(listing.account.skuCode),
              unitPriceBaseUnits: listing.account.unitPrice.toString(),
              supplierLabel: accountLabel("Proveedor", listing.account.supplier),
            }
          : null,
        order ? toPurchaseOrder(order.account, order.address) : null,
        config ? config.levelLimits[pact.account.level]?.toString() ?? "0" : "0",
      );
      summaries.push(summary);
    }
    return summaries;
  }

  async getPact(pactRef: string): Promise<PactDetail | null> {
    const live = await this.tryLivePact(pactRef);
    if (live) {
      this.provenance.live("pacts", "Pact, escrow, pedido e inventario leídos del clúster.");
      return live;
    }
    this.provenance.fallback("pacts", `el clúster no tiene un Pact en ${shortRef(pactRef)}`);
    return this.fixture.getPact(pactRef);
  }

  private async tryLivePact(pactRef: string): Promise<PactDetail | null> {
    try {
      const session = await this.session();
      const pact = await session.pact(pactRef);
      if (!pact) return null;
      const config = await session.config();
      const orders = await session.ordersByPact(pactRef);
      const order = orders[0] ?? null;
      const listing = order ? await session.listing(order.account.listing) : null;
      const inventory =
        order?.account.merchant && order.account.listing
          ? await session.inventory(order.account.merchant, order.account.listing)
          : null;
      const escrow = await session.escrow(pactRef);
      const summary = toPactSummary(
        pact.account,
        pactRef,
        listing
          ? {
              sku: skuOf(listing.account.skuCode),
              unitPriceBaseUnits: listing.account.unitPrice.toString(),
              supplierLabel: accountLabel("Proveedor", listing.account.supplier),
            }
          : null,
        order ? toPurchaseOrder(order.account, order.address) : null,
        config ? config.levelLimits[pact.account.level]?.toString() ?? "0" : "0",
      );
      return toPactDetail({
        pact: pact.account,
        address: pactRef,
        escrow,
        summary,
        order: order ? toPurchaseOrder(order.account, order.address) : null,
        inventory: inventory ? toInventoryRow(inventory) : null,
      });
    } catch {
      return null;
    }
  }

  async getSupplier(): Promise<SupplierProfileView> {
    return this.read(
      "supplier",
      async () => {
        const session = await this.session();
        const pacts = session.index.addresses.pacts;
        for (const address of pacts.slice(0, 5)) {
          const pact = await session.pact(address);
          if (!pact) continue;
          const profile = await session.supplier(pact.account.supplier);
          if (!profile) continue;
          const listingAddress = session.index.addresses.listings[0];
          const listing = listingAddress ? await session.listing(listingAddress) : null;
          return toSupplierProfile(
            profile.account,
            profile.address,
            listing ? toListing(listing.account, listing.address) : null,
          );
        }
        throw new Error("el clúster no tiene proveedor verificado en el rango leído");
      },
      () => this.fixture.getSupplier(),
      "Perfil del proveedor leído de su cuenta.",
    );
  }

  async getRestockOrder(): Promise<PurchaseOrderView | null> {
    return this.read(
      "restock",
      async () => {
        const session = await this.session();
        for (const address of session.index.addresses.orders.slice(0, 24)) {
          const entry = await session.order(address);
          if (!entry || entry.account.origin !== "restockAgent") continue;
          return toPurchaseOrder(entry.account, entry.address);
        }
        return null;
      },
      () => this.fixture.getRestockOrder(),
      "Pedido del agente descubierto por los eventos.",
    );
  }

  async getRestockPolicy(): Promise<RestockPolicyView> {
    return this.read(
      "restock",
      async () => {
        const session = await this.session();
        const borrower = session.index.addresses.merchants[0];
        if (!borrower) throw new Error("el clúster no tiene comercios en el rango leído");
        const policy = await session.restockPolicy(borrower);
        if (!policy) throw new Error("el comercio no tiene política de reposición");
        return toRestockPolicy(policy.account, "0");
      },
      () => this.fixture.getRestockPolicy(),
      "Política de reposición leída del clúster.",
    );
  }

  async getAgentActivity(): Promise<AgentActivityItem[]> {
    return this.read(
      "restock",
      async () => {
        const session = await this.session();
        const items: AgentActivityItem[] = [];
        for (const event of session.index.events) {
          if (event.name !== "OrderPlaced") continue;
          const data = event.data as unknown as Record<string, unknown>;
          if (Number(data.origin) !== 1) continue; // OrderOrigin::RestockAgent
          items.push({
            atUnix: Number(data.at),
            explanation:
              "Pedido automático de reposición, solo con unidades ya vendidas y dentro de los topes de la persona. Queda en custodia del programa hasta que confirme.",
            orderRef: typeof data.order === "string" ? data.order : null,
            qty: typeof data.qty === "number" ? data.qty : null,
            amountBaseUnits: typeof data.total === "bigint" ? data.total.toString() : null,
          });
        }
        return items.sort((a, b) => b.atUnix - a.atUnix);
      },
      () => this.fixture.getAgentActivity(),
      "Actividad del agente derivada de los eventos del programa.",
    );
  }

  async getDailyClose(): Promise<DailyCloseView> {
    return this.read(
      "daily-close",
      async () => {
        const session = await this.session();
        const pactAddress = session.index.addresses.pacts[0];
        if (!pactAddress) throw new Error("el clúster no tiene Pacts en el rango leído");
        const pact = await session.pact(pactAddress);
        if (!pact) throw new Error("no se pudo leer el Pact");
        const businessDate = Number(sdkBusinessDate(new Date()));
        const close = await session.dailyClose(pactAddress, businessDate);
        if (!close) {
          return toDailyClose({
            pactRef: pactAddress,
            businessDate: String(businessDate),
            declared: "0",
            pending: "0",
            state: "open",
            onTime: false,
          });
        }
        return toDailyClose({
          pactRef: pactAddress,
          businessDate: String(close.closeDate),
          declared: close.pendingAmount.toString(),
          pending: close.pendingFunderAmount.toString(),
          state: close.state === "settled" ? "settled" : close.state === "overdue" ? "overdue" : "open",
          onTime: close.onTime,
        });
      },
      () => this.fixture.getDailyClose(),
      "Cierre del día leído del clúster para la fecha de Caracas.",
    );
  }

  async getAuditEvents(filters?: AuditFilters): Promise<AuditEvent[]> {
    try {
      const session = await this.session();
      const events = session.index.events.map((event, index) => toAuditEvent(event, index));
      this.provenance.live(
        "audit",
        `${events.length} evento(s) decodificados de ${session.index.transactionsRead} transacción(es) del programa${session.index.truncated ? " (rango acotado)" : ""}.`,
      );
      return filterEvents(events, filters);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      this.provenance.fallback("audit", reason);
      return this.fixture.getAuditEvents(filters);
    }
  }

  async getBorrowerProfile(): Promise<BorrowerProfileView> {
    return this.read(
      "pacts",
      async () => {
        const session = await this.session();
        const merchantAddress = session.index.addresses.merchants[0];
        const pactAddress = session.index.addresses.pacts[0];
        if (!merchantAddress || !pactAddress) {
          throw new Error("el clúster no tiene comercios en el rango leído");
        }
        const [merchant, pact, escrow, orders] = await Promise.all([
          session.merchant(merchantAddress),
          session.pact(pactAddress),
          session.escrow(pactAddress),
          session.ordersByPact(pactAddress),
        ]);
        const order = orders[0] ?? null;
        const inventory =
          order && order.account.listing
            ? await session.inventory(merchantAddress, order.account.listing)
            : null;
        const levelEvent = [...session.index.events]
          .reverse()
          .find((event) => {
            if (event.name !== "LevelChanged") return false;
            const data = event.data as unknown as Record<string, unknown>;
            return data.merchant === merchantAddress;
          });
        const levelData = levelEvent?.data as unknown as Record<string, unknown> | undefined;
        return toBorrowerProfile({
          merchant,
          address: merchantAddress,
          levelUp:
            levelData && typeof levelData.previousLevel === "number" && typeof levelData.newLevel === "number"
              ? {
                  fromLevel: levelData.previousLevel,
                  toLevel: levelData.newLevel,
                  limitBaseUnits:
                    typeof levelData.limit === "bigint" ? levelData.limit.toString() : "0",
                }
              : null,
          onHandQty: inventory?.onHand ?? 0,
          repaidBaseUnits: escrow?.repaid.toString() ?? "0",
          outstandingBaseUnits: escrow?.outstanding.toString() ?? pact?.account.amount.toString() ?? "0",
        });
      },
      () => this.fixture.getBorrowerProfile(),
      "Perfil del comercio leído de su cuenta y del evento de nivel.",
    );
  }

  async getFunderProfile(): Promise<FunderProfileView> {
    return this.read(
      "pacts",
      async () => {
        const session = await this.session();
        const pactAddress = session.index.addresses.pacts[0];
        if (!pactAddress) throw new Error("el clúster no tiene Pacts en el rango leído");
        const pact = await session.pact(pactAddress);
        if (!pact) throw new Error("no se pudo leer el Pact");
        const funder = await session.sdk.fetchFunderProfile(
          (await liveContext()).reader,
          session.key(pact.account.funder),
        );
        return {
          label: accountLabel("Fondeador", pact.account.funder),
          // Fail closed: a funder is only "verified" when a KYC hash exists and the
          // account is not flagged.
          kycVerified: Boolean(funder && funder.kycHash.length > 0 && !funder.sanctioned),
          screeningNote: funder
            ? funder.sanctioned
              ? "Screening con alerta registrada: el piloto cierra el paso."
              : "Screening registrado en el clúster; el contenido es una referencia salteada."
            : "Sin registro de screening en este clúster.",
          accountRef: pact.account.funder,
        } satisfies FunderProfileView;
      },
      () => this.fixture.getFunderProfile(),
      "Perfil del fondeador leído de su cuenta.",
    );
  }

  async getScreenOnlyPreview(): Promise<ScreenOnlyPreview> {
    return this.fixture.getScreenOnlyPreview();
  }

  async getProvenance(): Promise<SurfaceProvenance[]> {
    return this.provenance.snapshot();
  }

  /* ----------------------------------------------------------- actions --- */

  async submit(action: ChainAction): Promise<ActionResult> {
    const names = instructionsFor(action);
    try {
      const prepared = await this.prepare(action);
      this.provenance.live(
        "actions",
        `${names.join(" + ")} preparadas y sin firmar (${prepared.length} instrucción(es)).`,
      );
      return {
        action,
        status: "unsigned",
        simulated: false,
        signingRequired: true,
        instructions: names,
        prepared,
        message:
          "Instrucciones preparadas con el SDK sobre el estado real del clúster. No se firmó ni se envió nada: el piloto no tiene firmante conectado.",
      };
    } catch (cause) {
      const reason = cause instanceof ActionUnavailable ? cause.reason : String(cause);
      this.provenance.fixture(
        "actions",
        `Acción no preparada; no se envió nada. Motivo: ${reason}`,
      );
      return {
        action,
        status: "rejected",
        simulated: false,
        signingRequired: true,
        instructions: names,
        prepared: [],
        message: `No se preparó la acción: ${reason}. No se firmó ni se envió nada.`,
      };
    }
  }

  /** Only the actions whose whole account set is derivable from chain state. */
  private async prepare(action: ChainAction): Promise<PreparedInstructionView[]> {
    const session = await this.session();
    const ctx: LiveContext = await liveContext();
    const programCtx = { programId: ctx.programId };

    const describe = (instruction: { programId: unknown; keys: unknown[]; data: Uint8Array }) => ({
      name: "instruction",
      programId: String(instruction.programId),
      accountCount: instruction.keys.length,
      dataBytes: instruction.data.length,
    });

    const reject = (reason: string): never => {
      throw new ActionUnavailable(reason);
    };

    switch (action.type) {
      case "mark-shipped": {
        const detail = await this.requirePact(session, action.pactRef);
        const order = detail.order ?? reject("el Pact no tiene pedido en custodia");
        const po = await session.order(order.accountRef);
        if (!po) return reject("no se pudo leer la cuenta del pedido");
        const instruction = await session.sdk.markShipped(programCtx, {
          supplierOwner: session.key(po.account.supplier),
          purchaseOrder: session.key(po.address),
          shipmentHash: await this.hashNote(action.shipmentNote ?? `despacho ${po.address}`),
        });
        return [describe(instruction)];
      }
      case "confirm-delivery": {
        const detail = await this.requirePact(session, action.pactRef);
        const po = detail.order ? await session.order(detail.order.accountRef) : null;
        if (!po) return reject("no se pudo leer la cuenta del pedido");
        const instruction = await session.sdk.confirmDelivery(programCtx, {
          merchant: session.key(po.account.merchant),
          purchaseOrder: session.key(po.address),
          pact: session.key(action.pactRef),
          supplierOwner: session.key(po.account.supplier),
          supplierSettlement: session.key(po.account.supplierSettlement),
          listing: session.key(po.account.listing),
          evidenceHash: await this.hashNote(`confirmacion ${po.address}`),
          usdcMint: session.key(await this.usdcMint(session)),
        });
        return [describe(instruction)];
      }
      case "open-dispute": {
        const detail = await this.requirePact(session, action.pactRef);
        const po = detail.order ? await session.order(detail.order.accountRef) : null;
        if (!po) return reject("no se pudo leer la cuenta del pedido");
        const instruction = await session.sdk.openDispute(programCtx, {
          merchant: session.key(po.account.merchant),
          purchaseOrder: session.key(po.address),
          supplierOwner: session.key(po.account.supplier),
          // The committed dispute-reason enum has no short-quantity variant, so a
          // short delivery is filed as "other" and the note carries the detail.
          reason:
            action.reason === "Damaged"
              ? "damaged"
              : action.reason === "ShortQuantity"
                ? "other"
                : "wrongItem",
          evidenceHash: await this.hashNote(action.evidenceNote ?? `reclamo ${po.address}`),
        });
        return [describe(instruction)];
      }
      case "confirm-terms": {
        const detail = await this.requirePact(session, action.pactRef);
        void detail;
        const config = await this.requireConfig(session);
        const instruction = await session.sdk.confirmTerms(programCtx, {
          pact: session.key(action.pactRef),
          attestor: session.key(config.complianceAuthority),
        });
        return [describe(instruction)];
      }
      case "freeze-line": {
        const config = await this.requireConfig(session);
        const merchant = session.index.addresses.merchants[0];
        if (!merchant) return reject("no hay comercio identificable en el clúster");
        const instruction = await session.sdk.freezeLine(programCtx, {
          authority: session.key(config.complianceAuthority),
          merchant: session.key(merchant),
          action:
            action.action === "Release" ? "release" : action.action === "WriteOff" ? "writeOff" : "freeze",
          reasonCode: action.reasonCode,
          pact: action.pactRef ? session.key(action.pactRef) : undefined,
        });
        return [describe(instruction)];
      }
      case "revoke-restock-policy": {
        const merchant = session.index.addresses.merchants[0];
        if (!merchant) return reject("no hay comercio identificable en el clúster");
        const instruction = await session.sdk.revokeRestockPolicy(programCtx, {
          caller: session.key(merchant),
          borrower: session.key(merchant),
          reasonCode: 1,
        });
        return [describe(instruction)];
      }
      case "set-agents-paused": {
        const config = await this.requireConfig(session);
        const instruction = await session.sdk.setAgentsPaused(programCtx, {
          authority: session.key(config.complianceAuthority),
          paused: action.paused,
        });
        return [describe(instruction)];
      }
      case "set-supplier-status": {
        const config = await this.requireConfig(session);
        const pactAddress = session.index.addresses.pacts[0];
        if (!pactAddress) return reject("no hay proveedor identificable en el clúster");
        const pact = await session.pact(pactAddress);
        if (!pact) return reject("no se pudo leer el Pact");
        const instruction = await session.sdk.setSupplierStatus(programCtx, {
          attestor: session.key(config.complianceAuthority),
          supplierOwner: session.key(pact.account.supplier),
          status: action.status,
          reasonCode: 1,
        });
        return [describe(instruction)];
      }
      case "fund-and-escrow":
      case "daily-close":
      case "expire-order":
      case "resolve-dispute":
      case "fund-restock-reserve":
      case "record-offchain-sale":
        return reject(
          "esta acción necesita la cuenta de token del firmante (y su autorización), y el piloto no tiene sesión conectada",
        );
      case "request-catalog-order":
        return reject(
          "crear un Pact y su pedido necesita el índice de pedidos del comercio y la firma de su cuenta; no hay sesión conectada",
        );
      case "set-restock-policy":
        return reject(
          "la política necesita la llave del agente y la reserva del comercio; no hay sesión conectada",
        );
      case "record-sku-sale":
        return reject(
          "el cobro por QR se compone con repay_split + record_sku_sale y necesita la cuenta de token del comprador",
        );
      default: {
        const exhaustive: never = action;
        return reject(`acción desconocida: ${JSON.stringify(exhaustive)}`);
      }
    }
  }

  private async requirePact(session: LiveSession, pactRef: string): Promise<PactDetail> {
    const detail = await this.tryLivePact(pactRef);
    if (!detail) throw new ActionUnavailable("no se pudo leer el Pact en el clúster");
    return detail;
  }

  private async requireConfig(session: LiveSession): Promise<ConfigAccount> {
    const config = await session.config();
    if (!config) throw new ActionUnavailable("no hay Config en el clúster");
    return config;
  }

  private async usdcMint(session: LiveSession): Promise<string> {
    const config = await this.requireConfig(session);
    return config.usdcMint;
  }

  /** Evidence hash for a note: sha256 of the text, never an invented payload. */
  private async hashNote(note: string): Promise<Uint8Array> {
    const { sha256Hex } = await import("../verify");
    const hex = await sha256Hex(new TextEncoder().encode(note));
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
}

function shortRef(value: string): string {
  return value.length > 10 ? `${value.slice(0, 4)}…${value.slice(-4)}` : value;
}

function skuOf(bytes: Uint8Array): string {
  const text = new TextDecoder()
    .decode(bytes)
    .replace(/\u0000+/g, "")
    .trim();
  return text.length > 0 ? text : "SKU";
}

/** Kept exported for tests: the order->state mapping is the one screens show. */
export const ORDER_STATE_FOR_TESTS = mapOrderState;
export type { PurchaseOrderAccount };
