/**
 * Root layout for the consolidated demo app (spec 004).
 *
 * One Next.js app, isolated role routes. `apps/merchant` stays an untouched
 * legacy skeleton and is never imported or built from here.
 */

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fiapact — piloto demostrativo",
  description:
    "Piloto Fiapact en localnet: datos de prueba, personas ficticias, dólares digitales de prueba.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
