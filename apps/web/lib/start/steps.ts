/**
 * The guided pilot flow of `/start` (spec 015 §2, §4).
 *
 * One typed manifest, one source of truth: the entry screen, the 8-step jump map
 * and the `<GuidedBar />` that rides on the existing `/borrower/*` routes all read
 * this file. Nothing here renders, and nothing here invents a route: every step
 * after Step 2 is a screen the app already had, reached with `?guided=1`.
 *
 * Product truth (spec 015 §5, `AGENTS.md` Rule 5):
 *  - Step 1 is not a registration and not a KYC: it is pilot access for the
 *    fictional personas, with zero personal data and no identity service behind
 *    it. (Bolívares, the one edge with a server, belong to spec 014 and stay out
 *    of this flow; the supplier payout in bolívares remains blocked.)
 *  - Bolívares only exist at the edges (spec 013). The Coco Pago Móvil rail is a
 *    manual pilot reconciliation, and the supplier payout in bolívares stays
 *    blocked and unverified.
 *  - Honesty pills come from `lib/honesty-labels.ts`; no screen retypes a label.
 *
 * `cueEn` is carried here on purpose: spec 015 §3's optional `ES | EN` toggle is
 * cut #1 of the spec's own cut list, so this lane ships Spanish only and the next
 * lane has the English one-liners without rewriting the manifest.
 */

import { DEVNET, PILOT, PILOT_MODE } from "../honesty-labels";

/** The eight steps a judge walks, in order. */
export type GuidedStepId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Where a step sits on the real-vs-screen-only split (spec 015 §5):
 *  - `pilot`       — fixture or test data, labelled `Piloto`.
 *  - `devnet`      — a real devnet write or a devnet read: labelled `Devnet`.
 *  - `pilot-rail`  — the Coco Pago Móvil rail: pilot, manual reconciliation.
 *  - `screen-only` — roadmap preview, no account behind it.
 *  - `blocked`     — explicitly unverified; never promised as working.
 */
export type StepSurface = "pilot" | "devnet" | "pilot-rail" | "screen-only" | "blocked";

export type GuidedStep = {
  id: GuidedStepId;
  /** Short name in plain Venezuelan Spanish. */
  title: string;
  /** The one-line action cue `<GuidedBar />` renders. */
  cue: string;
  /** English one-liner for the judge toggle of spec 015 §3 (not rendered yet). */
  cueEn: string;
  /** Where the step happens. Steps 1 and 2 share `/start`. */
  href: string;
  /** Label of the single primary action that advances the flow. */
  nextLabel?: string;
  /** Target of that action. Always keeps `?guided=1` on borrower routes. */
  next?: string;
  surface: StepSurface;
  /** Extra honest line for the jump map: a boundary, never a promise. */
  note?: string;
};

/** `sessionStorage` keys of the guided mode (spec 015 §2). Client-only. */
export const SESSION_GUIDED = "fiapact.guided";
export const SESSION_STEP = "fiapact.guided.step";

export const GUIDED_STEP_COUNT = 8;

export const GUIDED_STEPS: readonly GuidedStep[] = [
  {
    id: 1,
    title: "Acceso piloto",
    cue: "Elige un perfil ficticio del piloto.",
    cueEn: "Pick a fictional pilot profile. No signup, no paperwork.",
    href: "/start",
    surface: "pilot",
    note: "Sin clave, sin papeleo y sin datos personales.",
  },
  {
    id: 2,
    title: "Pedir crédito",
    cue: "Elige el propósito: mercancía, nunca efectivo.",
    cueEn: "Pick the purpose: goods for resale, never cash.",
    href: "/start",
    surface: "pilot",
    note: "El monto va directo al proveedor.",
  },
  {
    id: 3,
    title: "Catálogo",
    cue: "Elige 40 forros de Distribuidora Aurora y revisa tu tope.",
    cueEn: "Pick 40 phone cases from Distribuidora Aurora and check your limit.",
    href: "/borrower/catalog?guided=1",
    nextLabel: "Ver custodia",
    next: "/borrower/pact?guided=1",
    surface: "pilot",
  },
  {
    id: 4,
    title: "Custodia",
    cue: "El dinero espera hasta que confirmes que la mercancía llegó bien.",
    cueEn: "The money waits until you confirm the goods arrived in good shape.",
    href: "/borrower/pact?guided=1",
    nextLabel: "Cobrar venta",
    next: "/borrower/checkout?guided=1",
    surface: "pilot",
    note: "Custodia del programa, no del comercio.",
  },
  {
    id: 5,
    title: "Venta",
    cue: "Cobra una venta y mira cómo una parte abona sola a tu Pact.",
    cueEn: "Charge a sale and watch a slice repay your Pact by itself.",
    href: "/borrower/checkout?guided=1",
    nextLabel: "Cierre del día",
    next: "/borrower/daily-close?guided=1",
    surface: "pilot",
  },
  {
    id: 6,
    title: "Cierre",
    cue: "Liquida lo cobrado por Pago Móvil o efectivo con hora de Caracas.",
    cueEn: "Settle what you charged by Pago Móvil or cash, on Caracas time.",
    href: "/borrower/daily-close?guided=1",
    nextLabel: "Ver riel en Bs",
    next: "/borrower/checkout?guided=1&tab=coco",
    surface: "pilot",
    note: "Una sola fecha de cierre por día.",
  },
  {
    id: 7,
    title: "Bolívares",
    cue: `Bolívares solo en los bordes (Pago Móvil vía Coco · ${PILOT_MODE.toLowerCase()}). El pago al proveedor vía Coco sigue bloqueado.`,
    cueEn:
      "Bolívares live only at the edges (Pago Móvil through Coco, pilot mode). Supplier payout through Coco stays blocked.",
    href: "/borrower/checkout?guided=1&tab=coco",
    nextLabel: "Verificar prueba",
    next: "/profile#verificar-nivel",
    surface: "pilot-rail",
    note: "Conciliación manual · el pago al proveedor vía Coco no está verificado.",
  },
  {
    id: 8,
    title: "Prueba",
    cue: "Verifica tu nivel directo en devnet y revisa el registro público.",
    cueEn: "Verify your level straight on devnet, then read the public ledger.",
    href: "/profile#verificar-nivel",
    nextLabel: "Ver el registro público",
    next: "/audit",
    surface: "devnet",
    note: "La verificación la hace el navegador contra devnet.",
  },
] as const;

/** The pill a step wears. Every label comes from `lib/honesty-labels.ts`. */
export function stepLabel(surface: StepSurface): string {
  switch (surface) {
    case "devnet":
      return DEVNET;
    case "pilot-rail":
      return `${PILOT} · En proceso`;
    case "screen-only":
      return "Solo pantalla · Hoja de ruta";
    case "blocked":
      return "Bloqueado · No verificado";
    case "pilot":
    default:
      return PILOT;
  }
}

export function stepById(id: GuidedStepId): GuidedStep {
  const found = GUIDED_STEPS.find((step) => step.id === id);
  if (!found) throw new Error(`guided step ${id} is missing from the manifest`);
  return found;
}

/**
 * Which step a borrower route is on. `/borrower/checkout` is Steps 5 and 7, so
 * the Coco tab decides; Step 8 lives on the ops shell, where no bar is mounted.
 */
export function guidedStepFor(pathname: string, tab?: string | null): GuidedStep | null {
  const clean = (pathname || "/").split("?")[0].replace(/\/+$/, "") || "/";
  switch (clean) {
    case "/borrower/catalog":
      return stepById(3);
    case "/borrower/pact":
      return stepById(4);
    case "/borrower/checkout":
      return stepById(tab === "coco" ? 7 : 5);
    case "/borrower/daily-close":
      return stepById(6);
    case "/borrower":
      return stepById(2);
    case "/profile":
      return stepById(8);
    default:
      // `/borrower/restock` and everything else is a side route, not a step.
      return null;
  }
}

/** The installable shell the guided flow recommends to the PWA lane (spec 015 §6). */
export const RECOMMENDED_START_URL = "/start";
