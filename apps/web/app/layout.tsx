/**
 * Root layout — shared foundation for every route.
 *
 * Geist is shipped as a local variable font by the `geist` package, so the
 * typography needs no network at build or runtime. The design tokens live in
 * globals.css; the routed screens are owned by other lanes and keep working
 * because every legacy class name is preserved there.
 */

import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { FiapactAuthProvider } from "../components/auth/fiapact-auth-provider";
import { DynamicProvider } from "../components/dynamic/dynamic-provider";
import { ServiceWorkerRegistration } from "../components/pwa/register-service-worker";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Fiapact — el fiado que se paga solo",
    template: "%s · Fiapact",
  },
  description:
    "Piloto Fiapact: un Pact por comercio, dinero en custodia del programa hasta que confirmes, dólares digitales de prueba.",
  applicationName: "Fiapact",
  robots: { index: false, follow: false },
  // Installable shell: the manifest route plus the icon set iOS and Android
  // read from the document. Safari still takes its standalone metadata here,
  // not from the manifest, so `appleWebApp` is not redundant.
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/pwa/icon.svg", type: "image/svg+xml" },
      { url: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/pwa/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Fiapact",
    statusBarStyle: "default",
  },
  // A phone number in a pilot about pacts is always a false positive.
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#f5f7fb",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${outfit.variable} ${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <FiapactAuthProvider>
          {/* Spec 009: the dynamic layer is one wrapper. `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`
              renders the children only, which is the pre-009 behaviour. */}
          <DynamicProvider>{children}</DynamicProvider>
        </FiapactAuthProvider>
        {/* Installable shell: production-only service worker registration,
            rendered as nothing. */}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
