/**
 * Root layout — shared foundation for every route.
 *
 * Geist is shipped as a local variable font by the `geist` package, so the
 * typography needs no network at build or runtime. The design tokens live in
 * globals.css; the routed screens are owned by other lanes and keep working
 * because every legacy class name is preserved there.
 */

import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { DynamicProvider } from "../components/dynamic/dynamic-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Fiapact — el fiado que se paga solo",
    template: "%s · Fiapact",
  },
  description:
    "Piloto Fiapact: un Pact por comercio, dinero en custodia del programa hasta que confirmes, dólares digitales de prueba.",
  applicationName: "Fiapact",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        {/* Spec 009: the dynamic layer is one wrapper. `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`
            renders the children only, which is the pre-009 behaviour. */}
        <DynamicProvider>{children}</DynamicProvider>
      </body>
    </html>
  );
}
