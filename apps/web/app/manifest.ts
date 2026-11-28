/**
 * Web app manifest — what makes Fiapact installable (spec 004 §5 surface).
 *
 * Next serves this module at `/manifest.webmanifest` and injects the
 * `<link rel="manifest">` from the root metadata, so the route and the link
 * cannot drift apart.
 *
 * Rules kept here on purpose:
 *  - `start_url` is `/start?source=pwa` (spec 015): the landing stays the
 *    commercial teaser and an installed launch opens the guided mobile flow.
 *    `?source=pwa` keeps an installed launch distinguishable from a browser
 *    visit, so a future analytics or copy tweak never has to guess.
 *  - `scope` is `/`: every route of this app belongs to the installed shell.
 *  - Colours are the documented brand tokens (`--bg: #0a0a0a` in globals.css),
 *    not a new palette. The mark is the provisional placeholder described in
 *    `public/pwa/icon.svg`; the final logo is still an open decision
 *    (docs/brand.md §2) and is not invented here.
 *  - No `screenshots` entry: there are no approved store screenshots yet, and a
 *    manifest that advertises a fake install preview is a lie.
 *  - The description stays honest about the pilot and never promises a return.
 */

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Fiapact",
    short_name: "Fiapact",
    description:
      "Piloto Fiapact: un Pact paga el pedido de tu negocio y se devuelve con tus ventas. Dólares digitales de prueba en Devnet; no es dinero real.",
    lang: "es",
    dir: "ltr",
    start_url: "/start?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/pwa/icon.svg",
        type: "image/svg+xml",
        sizes: "any",
        purpose: "any",
      },
      {
        src: "/pwa/icon-192.png",
        type: "image/png",
        sizes: "192x192",
        purpose: "any",
      },
      {
        src: "/pwa/icon-512.png",
        type: "image/png",
        sizes: "512x512",
        purpose: "any",
      },
      {
        src: "/pwa/icon-maskable-512.png",
        type: "image/png",
        sizes: "512x512",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Mi perfil",
        short_name: "Perfil",
        description: "Nivel, tope y lo que queda por devolver.",
        url: "/borrower",
        icons: [{ src: "/pwa/icon-192.png", type: "image/png", sizes: "192x192" }],
      },
      {
        name: "Auditoría",
        short_name: "Auditoría",
        description: "El rastro completo del Pact, reconstruido desde el programa.",
        url: "/audit",
        icons: [{ src: "/pwa/icon-192.png", type: "image/png", sizes: "192x192" }],
      },
    ],
  };
}
