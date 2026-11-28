# pwa-shell

Lane: installable mobile web app shell for `apps/web` (technical PWA
infrastructure only: manifest, icons, service worker, offline page, registration,
install prompt). Not a landing redesign and not the onboarding flow.

Owner surfaces (this lane writes only these): `apps/web/app/manifest.ts`,
`apps/web/app/offline/**`, `apps/web/components/pwa/**`, `apps/web/public/sw.js`,
`apps/web/public/pwa/**`, and tightly scoped metadata edits in
`apps/web/app/layout.tsx`.

Not owned (other lanes): `app/page.tsx` and the landing components, borrower
screens, Coco (`app/coco/**`, `components/coco/**`, `lib/rails/coco/**`),
`app/globals.css`, `docs/**`, `specs/**`, `apps/web/next-env.d.ts`. Each of those
is left untouched; `next-env.d.ts` was already dirty when this lane started and
is not staged.

## Decisions

- **Manifest route**: `app/manifest.ts` (Next App Router convention) so the route
  and the `<link rel="manifest">` come from the same source. Served at
  `/manifest.webmanifest`.
- **Copy system**: `Piloto` / `Devnet` semantics from `lib/honesty-labels.ts`.
  No "Simulado", no "datos de prueba". The service-worker and offline copy never
  claim that displayed data is current.
- **Brand**: colours are the existing tokens (`--bg #0a0a0a`, warm paper ink
  `#f2efe9`, Solana purple `#9945FF` only as the small mark, per docs/brand.md
  §3). The mark is a **provisional placeholder** (an `F` next to the custody
  rail), not a logo decision: docs/brand.md §2 is still open (Reja / Trazo /
  Cuotas / QR partido).
- **No new npm dependency**: the icon PNGs are rasterised once from the committed
  SVG sources with ImageMagick; the app ships only the resulting files.
- **Service worker scope**: runtime caching only. Never POST, never
  cross-origin (RPC, explorer, price feeds), never `/api/**`, never the live
  chain poller. Navigations are network-only with the precached `/offline`
  fallback — a cached HTML page would show yesterday's balance next to today's
  label, which is exactly the dishonesty the copy gates exist to prevent.

## Tasks

- [x] T1 — Icons + manifest: provisional mark as SVG source, PNG 192/512,
  maskable 512, apple touch 180; `app/manifest.ts` with
  `start_url: "/?source=pwa"`, `scope: "/"`, `display: "standalone"`, brand
  background/theme, 4 icon entries and two shortcuts. Commit `8a34dbc`.
- [x] T2 — `public/sw.js` (versioned caches, activate cleanup, skipWaiting +
  clientsClaim, network-first navigations → `/offline`, cache-first static
  assets, hard passthrough for POST / cross-origin / `/api/**`) plus
  `app/offline/page.tsx` in plain Spanish with links to `/` and `/borrower`.
  Commit `1bb3176`.
- [x] T3 — `components/pwa/**` (registration client component, no-op outside
  production and when service workers are unsupported; `InstallPwaButton` +
  instructions for a later landing integration) and the root-layout metadata
  wiring (`manifest`, `icons`, `appleWebApp`, `formatDetection`).
  Commit `4a34f32`.
- [x] T4 — Gates observed on the final tree:
  - `node scripts/check-copy.mjs` → 167 files scanned, 0 hits on every gate.
  - `npx tsc --noEmit` → 0 errors in this lane's paths. It still fails on
    `components/landing/scroll-reveal.tsx`, which belongs to the landing lane and
    was untracked when this lane started; nothing here touches it.
  - Production build, run in an isolated copy of the tree so the live dev server
    on `:3000` and its `.next` were not disturbed: 23 static pages, including
    `/manifest.webmanifest` and `/offline`. The copy needed one
    verification-only patch (`typescript.ignoreBuildErrors`) because of the
    landing lane's tsc errors; the committed `next.config.ts` is untouched.
  - `next start` on that copy served `/manifest.webmanifest`
    (`application/manifest+json`, 1187 b), `/sw.js` (`application/javascript`,
    5529 b), `/offline` (200 html), `/pwa/icon-512.png` and
    `/pwa/apple-touch-icon.png`. The production HTML carries
    `<link rel="manifest">`, the apple touch icon and `theme-color #0a0a0a`, and
    the client chunk contains the `/sw.js` registration (production only).

## Follow-ups for other lanes

- `app/page.tsx` (landing lane): drop `<InstallPwaButton />` from
  `components/pwa` where it fits; nothing else is needed.
- The dev-server smoke test proved installability plumbing only. A real
  Lighthouse/Chrome install run on a deployed origin is still pending, and
  `sw.js` has not been exercised against a real offline device.

## Icon regeneration (recorded, not part of the build)

```sh
cd apps/web/public/pwa
magick -background "#0a0a0a" -density 384 icon.svg -resize 192x192 \
  -strip -define png:compression-level=9 -define png:color-type=2 PNG24:icon-192.png
magick -background "#0a0a0a" -density 384 icon.svg -resize 512x512 \
  -strip -define png:compression-level=9 -define png:color-type=2 PNG24:icon-512.png
magick -background "#0a0a0a" -density 384 icon-maskable.svg -resize 512x512 \
  -strip -define png:compression-level=9 -define png:color-type=2 PNG24:icon-maskable-512.png
magick -background "#0a0a0a" -density 384 icon.svg -resize 180x180 \
  -strip -define png:compression-level=9 -define png:color-type=2 PNG24:apple-touch-icon.png
```

`PNG24` keeps the apple touch icon fully opaque, which iOS requires; the mark
itself is a full-bleed square because the OS applies the mask.

## Native review preflight (RDD is on)

`gentle_review inspect` was run against this slice
(`baseRef=bf17f0e61334edcad3e39d2ce028fc9071ddae0e`, `committedOnly`, full hash).
No lineage was created: inspect is pre-lineage and nothing was frozen.

The offered candidate is **not this lane's slice**. Because the shared tree moved
while this lane worked, the base-diff from that base reaches HEAD and therefore
carries the landing lane's commits (`6af33a5`, `bfa9de2`) and its in-flight
untracked files as well. `inspect` resolved the intended-untracked stop with
`untrackedScope: "exclude"` and offered a consent-gated START
(`--consent=relay`, `review-38ce96161adde52f`).

START was deliberately not invoked: it would freeze and review another lane's
committed work under this lane's authority, and the candidate would be stale
within minutes. The orchestrator/human decides whether to start it, on which
candidate, and when the tree is quiet.

## Not verified (left to integration QA)

- A real install on a device or a Lighthouse installability run on a deployed
  origin: this lane has no deployed host.
- The offline path with the network actually gone: `sw.js` is production-only by
  design, so it cannot be exercised against `next dev`.
- That the compressed icon PNGs look right under an aggressive Android mask and
  on an iOS home screen: only the rendered files were inspected, not a device.
