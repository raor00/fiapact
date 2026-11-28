/**
 * Fiapact service worker — runtime caching only, never a data store.
 *
 * What it is allowed to keep:
 *  - the offline notice (`/offline`) and the app mark, precached so the notice
 *    can render with no network at all;
 *  - same-origin static assets (Next's hashed `/_next/static/**`, `/pwa/**`,
 *    fonts, CSS, images), cache-first, because a hashed asset never lies.
 *
 * What it must never keep:
 *  - anything that is not a GET — a POST is a state change, and replaying one
 *    from a cache would be worse than failing;
 *  - anything cross-origin: the RPC endpoint, the explorer, price feeds and
 *    every other third-party read are somebody else's truth, not ours;
 *  - `/api/**`, which is where the live in-app event stream and any dynamic
 *    chain read live;
 *  - navigations. A server-rendered page carries amounts read from the chain,
 *    so a cached copy would render yesterday's balance under today's label.
 *    Navigations are network-only and fall back to this module's notice.
 *
 * Bump `VERSION` when the caching rules change; the `activate` handler deletes
 * every cache whose name this version does not own.
 */

const VERSION = "v1";

const SHELL_CACHE = `fiapact-shell-${VERSION}`;
const STATIC_CACHE = `fiapact-static-${VERSION}`;

const OFFLINE_URL = "/offline";

/** Small, static, and needed exactly when the network is gone. */
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/pwa/icon.svg",
  "/pwa/icon-192.png",
  "/pwa/icon-maskable-512.png",
];

/** Same-origin paths that are live data even though they are GETs. */
const NEVER_CACHE_PATH = [/^\/api\//, /^\/sw\.js$/];

const STATIC_PREFIXES = ["/_next/static/", "/pwa/"];

const STATIC_EXTENSION = /\.(?:css|js|mjs|png|svg|webp|avif|ico|woff2?|ttf|webmanifest)$/;

const STATIC_DESTINATIONS = new Set(["style", "script", "font", "image", "manifest"]);

/**
 * Last-resort notice if the precache itself is missing (an install that raced a
 * navigation). Same wording as `/offline`: it says the state is unknown instead
 * of pretending a stale page is current.
 */
const OFFLINE_HTML = `<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión · Fiapact</title>
<body style="margin:0;padding:24px;background:#0a0a0a;color:#f2efe9;font:16px/1.5 ui-sans-serif,system-ui,sans-serif">
<h1 style="font-size:20px">Sin conexión</h1>
<p>No podemos confirmar el estado de tu Pact ahora mismo. Esta pantalla no muestra saldos ni movimientos.</p>
<p>Modo piloto · dólares digitales de prueba. No es dinero real.</p>
<p><a style="color:#f2efe9" href="/">Volver al inicio</a></p>
</body>
</html>`;

function isCacheableResponse(response) {
  return Boolean(response) && response.ok && response.type === "basic";
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // One missing asset must not abort the install: `/offline` is the entry
      // that matters, the rest only makes the notice look like Fiapact.
      await Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => undefined),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, STATIC_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Not a GET: no respondWith at all, so the browser talks to the network.
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Cross-origin: RPC, explorer, any third-party read. Never intercepted.
  if (url.origin !== self.location.origin) return;

  if (NEVER_CACHE_PATH.some((pattern) => pattern.test(url.pathname))) return;

  if (request.mode === "navigate") {
    event.respondWith(networkOnlyNavigation(request));
    return;
  }

  if (isStaticAsset(url, request)) {
    event.respondWith(cacheFirstStatic(event));
  }

  // Everything else same-origin is a pass-through: the browser fetches it and
  // nothing is written to a cache.
});

function isStaticAsset(url, request) {
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return true;
  if (STATIC_EXTENSION.test(url.pathname)) return true;
  return STATIC_DESTINATIONS.has(request.destination);
}

async function networkOnlyNavigation(request) {
  try {
    // Deliberately not cached: see the header note.
    return await fetch(request);
  } catch {
    const cached = await caches.match(OFFLINE_URL, { cacheName: SHELL_CACHE });
    if (cached) return cached;
    return new Response(OFFLINE_HTML, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
}

async function cacheFirstStatic(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;

  try {
    const response = await fetch(event.request);
    if (isCacheableResponse(response)) {
      event.waitUntil(
        cache.put(event.request, response.clone()).catch(() => undefined),
      );
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}
