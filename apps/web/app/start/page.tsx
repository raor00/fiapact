/**
 * `/start` — the guided pilot entry (spec 015).
 *
 * A server route that renders one client component: the whole screen is a
 * selector, so it needs no adapter read and no chain access. Nothing is written
 * to a database or an identity service; the only state is `sessionStorage`, which
 * switches the guided bar on across the existing `/borrower/*` screens.
 */

import type { Metadata } from "next";
import { StartFlow } from "../../components/start/start-flow";

export const metadata: Metadata = {
  title: "Acceso piloto — Fiapact",
  description:
    "Recorrido guiado del piloto Fiapact: acceso con perfiles ficticios, pedido con propósito, custodia, venta, cierre y verificación. Dólares digitales de prueba.",
};

export default function StartPage() {
  return <StartFlow />;
}
