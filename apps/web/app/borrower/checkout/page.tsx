/**
 * /borrower/checkout — charge a sale with QR, declare a Pago Móvil sale, or take
 * the primary Coco Pago Móvil rail in place (spec 004 §3.1 B4; spec 008 §4.1).
 *
 * The Coco case is embedded, never a redirect: the shopkeeper stays in Fiapact
 * for the whole flow.
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { caracasDateFor } from "../../../lib/rails/coco/simulated-adapter";
import { CheckoutPanel, type CheckoutMode } from "./checkout-panel";

export const metadata = {
  title: "Cobrar venta — Fiapact",
};

/** Spec 015 Step 7 opens this screen with `?tab=coco` so the pilot rail is one tap away. */
type BorrowerCheckoutPageProps = {
  searchParams?: Promise<{ tab?: string }>;
};

export default async function BorrowerCheckoutPage({ searchParams }: BorrowerCheckoutPageProps) {
  const tab = (await searchParams)?.tab;
  const initialMode: CheckoutMode = tab === "coco" ? "coco" : tab === "movil" ? "movil" : "qr";
  const adapter = getChainAdapter();
  const [listings, pacts, nowUnix] = await Promise.all([
    adapter.listListings(),
    adapter.listPacts(),
    adapter.now(),
  ]);
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cobrar venta</h1>
          <p>
            Cada venta devuelve un poquito del Pact, sin que tengas que acordarte. Tú solo cobras
            como siempre.
          </p>
        </div>
      </div>

      <section
        className="card"
        aria-label="Cómo se mueven los bolívares en este piloto"
        style={{ marginBottom: "var(--space-4)" }}
      >
        <div className="card-head">
          <h2>Cómo se usan los bolívares aquí</h2>
          <span className="pill pill-trust">Piloto · Pago Móvil</span>
        </div>
        <div className="grid grid-3" style={{ gap: "var(--space-3)" }}>
          <div style={{ padding: "12px 14px", borderRadius: "16px", background: "var(--surface-2)" }}>
            <strong style={{ display: "block", marginBottom: "4px", color: "var(--trust-text)" }}>
              1 · Tu cliente paga en Bs
            </strong>
            <span style={{ fontSize: "var(--step--1)", color: "var(--fg-muted)" }}>
              Cobra con Pago Móvil vía Coco dentro de Fiapact. En piloto la conciliación es manual y
              no mueve bolívares reales.
            </span>
          </div>
          <div style={{ padding: "12px 14px", borderRadius: "16px", background: "var(--surface-2)" }}>
            <strong style={{ display: "block", marginBottom: "4px", color: "var(--ok-text)" }}>
              2 · Se abona a tu Pact
            </strong>
            <span style={{ fontSize: "var(--step--1)", color: "var(--fg-muted)" }}>
              El cierre del día (hora de Caracas) liquida el porcentaje acordado en dólares digitales
              de prueba.
            </span>
          </div>
          <div style={{ padding: "12px 14px", borderRadius: "16px", background: "var(--surface-2)" }}>
            <strong style={{ display: "block", marginBottom: "4px", color: "var(--brand-text)" }}>
              3 · Proveedor cobra en Bs
            </strong>
            <span style={{ fontSize: "var(--step--1)", color: "var(--fg-muted)" }}>
              Cuando confirmas la entrega, el proveedor solicita su pago en bolívares desde su portal
              en modo prueba.
            </span>
          </div>
        </div>
      </section>

      <CheckoutPanel
        listings={listings}
        initialMode={initialMode}
        outstandingBaseUnits={detail?.outstandingBaseUnits ?? "0"}
        repaidBaseUnits={detail?.repaidBaseUnits ?? "0"}
        onHandQty={detail?.inventory.onHandQty ?? 0}
        pactRef={detail?.summary.pactRef ?? "—"}
        caracasDate={caracasDateFor(nowUnix)}
      />
    </>
  );
}
