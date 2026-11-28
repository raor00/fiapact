/**
 * Spanish gloss for the canonical event set (spec 003 §4.4, 32 events) and for
 * the ledger origin column. The canonical English event name always stays
 * visible next to the gloss: the audit page proves the program, not our copy.
 */

import type { MoneyTrailLeg } from "./types";

export const EVENT_GLOSS: Record<string, string> = {
  ConfigInitialized: "Plataforma inicializada",
  AttestationIssued: "Atestación de identidad emitida",
  PactCreated: "Pact creado",
  TermsConfirmed: "Términos confirmados",
  PactFunded: "Pact fondeado",
  SupplierPaid: "Pago al proveedor",
  SaleSplit: "Repago de una venta",
  SaleRecorded: "Venta declarada registrada",
  DayClosed: "Cierre del día",
  LineFrozen: "Línea congelada",
  ScreeningRecorded: "Screening registrado",
  PactEvaluated: "Pact evaluado",
  LevelChanged: "Nivel actualizado",
  LineReleased: "Línea reactivada",
  LineLocked: "Línea bloqueada",
  PactDefaulted: "Pact incumplido",
  MarketInitialized: "Mercado inicializado",
  SupplierRegistered: "Proveedor registrado",
  SupplierStatusChanged: "Estado del proveedor cambiado",
  ListingCreated: "Publicación creada",
  OrderPlaced: "Pedido creado",
  OrderEscrowed: "Pedido en custodia",
  OrderShipped: "Pedido despachado",
  DeliveryConfirmed: "Entrega confirmada",
  EscrowReleased: "Custodia liberada",
  OrderRefunded: "Pedido reembolsado",
  DisputeOpened: "Disputa abierta",
  DisputeResolved: "Disputa resuelta",
  SkuSold: "Unidad vendida por QR",
  RestockPolicySet: "Política de reposición activada",
  RestockPolicyRevoked: "Política de reposición apagada",
  AgentsPausedChanged: "Freno de agentes actualizado",
};

export const ORIGIN_LABELS: Record<MoneyTrailLeg["origin"], string> = {
  "quien-pide": "Quien pide",
  proveedor: "Proveedor",
  fondeador: "Fondeador",
  oficial: "Oficial",
  agente: "Agente",
};

export const ORIGIN_FILTERS: { value: MoneyTrailLeg["origin"] | "todos"; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "quien-pide", label: "Quien pide" },
  { value: "agente", label: "Agente" },
  { value: "proveedor", label: "Proveedor" },
  { value: "fondeador", label: "Fondeador" },
  { value: "oficial", label: "Oficial" },
];

export function eventGloss(event: string): string {
  return EVENT_GLOSS[event] ?? "Evento del programa";
}
