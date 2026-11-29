/**
 * The 12 real captures of the running app (spec 012 §3.2).
 *
 * Every entry here is a screenshot taken from the app itself — never a mockup,
 * never an invented screen. The files live in `apps/web/public/showcase/` and are
 * produced by the capture lane (`apps/web/scripts/capture-showcase.mjs`); this
 * module is the typed inventory the landing renders. Filenames, viewports and
 * Spanish `alt` text are the spec table verbatim.
 *
 * `width`/`height` are the intrinsic pixel size of each file. They are declared
 * as HTML attributes and mirrored by a CSS `aspect-ratio`, so a missing or slow
 * file keeps its exact box and the layout never shifts: CLS stays 0.
 *
 * `source` is the honesty label for the frame: a capture of the app running in
 * pilot mode is `pilot`; a capture whose value was decoded from the cluster is
 * `devnet`. Never claim the second for the first.
 */

export type ShowcaseViewport = "phone" | "desktop";
export type ShowcaseSource = "pilot" | "devnet";
export type ShowcaseGroup = "borrower" | "ops";

export type ShowcaseShot = {
  /** Two-digit id, rendered as the frame index. */
  id: string;
  /** File name inside `public/showcase/`. */
  file: string;
  /** Live route the frame proves. */
  route: string;
  viewport: ShowcaseViewport;
  group: ShowcaseGroup;
  width: number;
  height: number;
  title: string;
  /** Plain Spanish alt text (spec 012 §3.2). */
  alt: string;
  source: ShowcaseSource;
};

export const SHOWCASE_SHOTS: ShowcaseShot[] = [
  {
    id: "01",
    file: "01-borrower-profile-levels.webp",
    route: "/borrower",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "Tu nivel, paso a paso",
    alt: "Vista móvil del perfil de Carmen con su nivel actual y la escalera Tu camino de niveles en español claro.",
    source: "pilot",
  },
  {
    id: "02",
    file: "02-borrower-catalog-proposal.webp",
    route: "/borrower/catalog",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "El pedido, en custodia",
    alt: "Vista móvil del catálogo de proveedores verificados con la propuesta de compra de 40 forros a Distribuidora Aurora en custodia del programa.",
    source: "pilot",
  },
  {
    id: "03",
    file: "03-borrower-pact-confirm-modal.webp",
    route: "/borrower/pact",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "Confirma lo que llegó",
    alt: "Modal móvil de confirmación de entrega con el aviso Confirma solo si revisaste la mercancía antes de liberar el pago al proveedor.",
    source: "pilot",
  },
  {
    id: "04",
    file: "04-borrower-checkout-coco.webp",
    route: "/borrower/checkout",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "Cobro con Pago Móvil",
    alt: "Vista móvil de Cobrar venta con la pestaña Pago Móvil vía Coco dentro de Fiapact y su comprobante en modo piloto.",
    source: "pilot",
  },
  {
    id: "05",
    file: "05-borrower-daily-close.webp",
    route: "/borrower/daily-close",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "Cierre del día",
    alt: "Vista móvil del Cierre del día con fecha de Caracas y el resumen de ventas en Pago Móvil o efectivo por liquidar.",
    source: "pilot",
  },
  {
    id: "06",
    file: "06-borrower-restock.webp",
    route: "/borrower/restock",
    viewport: "phone",
    group: "borrower",
    width: 390,
    height: 844,
    title: "Reposición con topes",
    alt: "Vista móvil de reposición automática dentro de tus topes, reserva de ventas propias y el botón rojo para apagarla.",
    source: "pilot",
  },
  {
    id: "07",
    file: "07-funder-marketplace.webp",
    route: "/funder",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Pacts nominativos",
    alt: "Pantalla de escritorio del fondeador con Pacts nominativos, desglose por producto, insignia de proveedor verificado y tarjeta de hoja de ruta.",
    source: "pilot",
  },
  {
    id: "08",
    file: "08-supplier-portal.webp",
    route: "/supplier",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Custodia antes de despachar",
    alt: "Portal de Distribuidora Aurora en escritorio mostrando el pedido pagado y en custodia, contadores de entregas y acción de despacho.",
    source: "pilot",
  },
  {
    id: "09",
    file: "09-officer-panel.webp",
    route: "/officer",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Arbitraje humano",
    alt: "Panel del oficial de cumplimiento con confirmación de términos, resolución de disputas todo o nada, congelamiento de línea y pausa de agentes.",
    source: "pilot",
  },
  {
    id: "10",
    file: "10-public-audit.webp",
    route: "/audit",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Auditoría pública",
    alt: "Pantalla de auditoría pública en escritorio con el rastro del dinero, tabla por producto, verificación de huella y enlaces al explorador.",
    source: "pilot",
  },
  {
    id: "11",
    file: "11-profile-verify-level.webp",
    route: "/profile#verificar-nivel",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Verificar nivel",
    alt: "Pantalla Análisis de perfil y nivel con cada entrada verificable y el resultado de Verificar nivel directo desde el navegador.",
    source: "pilot",
  },
  {
    id: "12",
    file: "12-money-trail-dock-release.webp",
    route: "/pact/1042",
    viewport: "desktop",
    group: "ops",
    width: 1440,
    height: 900,
    title: "Rastro del dinero",
    alt: "Detalle del Pact con el panel flotante Rastro del dinero abierto y la franja de liberación de custodia al proveedor.",
    source: "pilot",
  },
];

export const SHOWCASE_TOTAL = SHOWCASE_SHOTS.length;

export const SHOWCASE_BORROWER_COUNT = SHOWCASE_SHOTS.filter(
  (shot) => shot.group === "borrower",
).length;

export const SHOWCASE_OPS_COUNT = SHOWCASE_SHOTS.filter((shot) => shot.group === "ops").length;

/** Public path for a shot; the file itself is produced by the capture lane. */
export function showcaseSrc(shot: ShowcaseShot): string {
  return `/showcase/${shot.file}?v=5`;
}

/** Catalog lookup, so a section can reuse a shot without retyping its filename. */
export function shotById(id: string): ShowcaseShot | undefined {
  return SHOWCASE_SHOTS.find((shot) => shot.id === id);
}
