#!/usr/bin/env node
/**
 * capture-showcase.mjs — real screenshots of the running app for the landing
 * gallery (spec 012 §3).
 *
 * Zero new dependencies on purpose: Node's built-in `fetch` and `WebSocket`
 * drive a headless Chrome over the DevTools Protocol, and `cwebp` (Homebrew)
 * encodes the WebP files. Nothing here mocks, redraws or invents UI: every shot
 * is `Page.captureScreenshot` of a real route of this app.
 *
 * Usage (from `apps/web`, with the app already running):
 *
 *   pnpm --filter @fiapact/web start -- --port 3457   # or `next dev --port 3457`
 *   SHOWCASE_BASE_URL=http://127.0.0.1:3457 node scripts/capture-showcase.mjs
 *
 * Env:
 *   SHOWCASE_BASE_URL  target server (default http://127.0.0.1:3000)
 *   CHROME_BIN         Chrome/Chromium binary (default: macOS Google Chrome, then PATH)
 *   SHOWCASE_ONLY      comma/space separated shot ids or 2-digit prefixes, e.g. "01,04,11"
 *   SHOWCASE_MODE      force the manifest `source` ("devnet" | "piloto"); default detected
 *
 * Guarantees:
 *   - One unique throwaway Chrome profile under the OS temp dir; it is removed at
 *     the end only if this process created it. Nothing else is ever deleted.
 *   - Determinism protocol before every shot (spec 012 §3.1): intro-motion is
 *     marked as seen, `prefers-reduced-motion: reduce` is emulated, device
 *     metrics are pinned, load + fonts + settle are awaited.
 *   - Size budgets are reported per shot and for the whole gallery; the process
 *     exits non-zero when a budget or a structural check fails, so a broken
 *     capture cannot silently ship.
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(HERE, "..");
const OUT_DIR = join(WEB_ROOT, "public", "showcase");
const MANIFEST_PATH = join(WEB_ROOT, "lib", "landing", "showcase-manifest.json");

const BASE_URL = (process.env.SHOWCASE_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const ONLY = (process.env.SHOWCASE_ONLY ?? "")
  .split(/[\s,]+/)
  .map((value) => value.trim())
  .filter(Boolean);

const PHONE_VIEW = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
const DESKTOP_VIEW = { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false };

/** Phone files stay 2× crisp (780×1688); desktops are downscaled to CSS size. */
const PHONE_OUT = { width: 780, height: 1688 };
const PHONE_OUT_SMALL = { width: 390, height: 844 };
const DESKTOP_OUT = { width: 1440, height: 900 };

const PHONE_BUDGET = 90 * 1024;
const DESKTOP_BUDGET = 120 * 1024;
const TOTAL_BUDGET = Math.round(1.1 * 1024 * 1024);

const INTRO_KEY = "fiapact.intro.seen";
const DOCK_KEY = "fiapact.dock.expanded";

/* ------------------------------------------------------------------ helpers */

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function log(...parts) {
  process.stdout.write(`${parts.join(" ")}\n`);
}

function warn(...parts) {
  process.stderr.write(`! ${parts.join(" ")}\n`);
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function freePort() {
  return new Promise((done, fail) => {
    const server = createServer();
    server.unref();
    server.on("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    const found = spawnSync("which", [name], { encoding: "utf8" });
    const path = found.status === 0 ? found.stdout.trim() : "";
    if (path && existsSync(path)) return path;
  }
  throw new Error(
    [
      "No Chrome/Chromium binary found.",
      "Install Google Chrome, or point CHROME_BIN at a Chrome/Chromium executable:",
      "  CHROME_BIN='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node scripts/capture-showcase.mjs",
    ].join("\n"),
  );
}

function findCwebp() {
  if (process.env.CWEBP_BIN && existsSync(process.env.CWEBP_BIN)) return process.env.CWEBP_BIN;
  const found = spawnSync("which", ["cwebp"], { encoding: "utf8" });
  const path = found.status === 0 ? found.stdout.trim() : "";
  if (path && existsSync(path)) return path;
  return null;
}

/* -------------------------------------------------------- CDP transport */

class Cdp {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #waiters = [];

  static async connect(url, timeoutMs = 15000) {
    if (typeof WebSocket !== "function") {
      throw new Error("This Node build has no global WebSocket; Node 22+ is required.");
    }
    const deadline = Date.now() + timeoutMs;
    let lastError;
    while (Date.now() < deadline) {
      try {
        const connection = new Cdp();
        await connection.#open(url);
        return connection;
      } catch (cause) {
        lastError = cause;
        await sleep(150);
      }
    }
    throw lastError ?? new Error(`Could not open a CDP socket at ${url}`);
  }

  #open(url) {
    return new Promise((done, fail) => {
      const socket = new WebSocket(url);
      this.#socket = socket;
      const timer = setTimeout(() => fail(new Error(`CDP socket timeout for ${url}`)), 10000);
      socket.onopen = () => {
        clearTimeout(timer);
        done();
      };
      socket.onerror = (event) => {
        clearTimeout(timer);
        fail(new Error(`CDP socket error: ${event?.message ?? "unknown"}`));
      };
      socket.onclose = () => {
        for (const pending of this.#pending.values()) {
          pending.reject(new Error("CDP socket closed"));
        }
        this.#pending.clear();
      };
      socket.onmessage = (event) => this.#dispatch(event.data);
    });
  }

  #dispatch(raw) {
    let message;
    try {
      message = JSON.parse(typeof raw === "string" ? raw : Buffer.from(raw).toString("utf8"));
    } catch {
      return;
    }
    if (typeof message.id === "number") {
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      this.#pending.delete(message.id);
      if (message.error) pending.reject(new Error(`${message.error.message} (${message.error.code})`));
      else pending.resolve(message.result ?? {});
      return;
    }
    if (!message.method) return;
    const remaining = [];
    for (const waiter of this.#waiters) {
      const sessionMatches = waiter.sessionId === undefined || waiter.sessionId === message.sessionId;
      if (waiter.method === message.method && sessionMatches) {
        clearTimeout(waiter.timer);
        waiter.resolve(message.params ?? {});
      } else {
        remaining.push(waiter);
      }
    }
    this.#waiters = remaining;
  }

  send(method, params = {}, sessionId) {
    const id = this.#nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((done, fail) => {
      this.#pending.set(id, { resolve: done, reject: fail });
      try {
        this.#socket.send(JSON.stringify(payload));
      } catch (cause) {
        this.#pending.delete(id);
        fail(cause);
      }
    });
  }

  waitFor(method, sessionId, timeoutMs = 15000) {
    return new Promise((done, fail) => {
      const waiter = { method, sessionId, resolve: done, reject: fail };
      waiter.timer = setTimeout(() => {
        this.#waiters = this.#waiters.filter((entry) => entry !== waiter);
        fail(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      this.#waiters.push(waiter);
    });
  }

  close() {
    try {
      this.#socket?.close();
    } catch {
      /* already closed */
    }
  }
}

/* ---------------------------------------------------- in-page tooling */

/**
 * Injected into every new document. Provides the tiny DOM verbs the shot
 * recipes need, and hides Next's dev overlay so a `next dev` capture looks like
 * the production build instead of a developer screen.
 */
const PAGE_HELPERS = `
(() => {
  const norm = (value) => String(value ?? "").replace(/\\s+/g, " ").trim();
  const controls = () =>
    Array.from(document.querySelectorAll('button, [role="tab"], [role="button"], a, label, select'));
  const api = {
    norm,
    text: (selector) => {
      const el = selector ? document.querySelector(selector) : document.body;
      return norm(el ? el.innerText : "");
    },
    seen: (needle) => norm(document.body.innerText).includes(norm(needle)),
    find: (needle, selector) => {
      const wanted = norm(needle).toLowerCase();
      const nodes = selector ? Array.from(document.querySelectorAll(selector)) : controls();
      return (
        nodes.find((node) => norm(node.textContent).toLowerCase() === wanted) ||
        nodes.find((node) => norm(node.textContent).toLowerCase().includes(wanted)) ||
        null
      );
    },
    scrollTo: (needle, block) => {
      const target =
        (needle.startsWith('#') || needle.startsWith('.') || needle.startsWith('[')
          ? document.querySelector(needle)
          : null) || api.find(needle) || api.find(needle, 'h1, h2, h3, h4, p, div, li, section');
      if (!target) return false;
      target.scrollIntoView({ block: block || 'center', inline: 'nearest', behavior: 'instant' });
      return true;
    },
    click: (needle, selector) => {
      const target = api.find(needle, selector);
      if (!target) return false;
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      target.click();
      return true;
    },
    scrollTop: () => window.scrollTo({ top: 0, behavior: 'instant' }),
    scrollBy: (dy) => window.scrollBy({ top: dy, behavior: 'instant' }),
    metrics: () => ({
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollY: Math.round(window.scrollY),
      textLength: norm(document.body.innerText).length,
      title: document.title,
    }),
  };
  window.__showcase = api;
  const hideDevOverlay = () => {
    if (!document.head || document.getElementById('showcase-hide-dev')) return;
    const style = document.createElement('style');
    style.id = 'showcase-hide-dev';
    style.textContent = 'nextjs-portal{display:none!important}';
    document.head.appendChild(style);
  };
  if (document.head) hideDevOverlay();
  document.addEventListener('DOMContentLoaded', hideDevOverlay, { once: true });
  document.addEventListener('DOMContentLoaded', () => {
    for (const node of document.querySelectorAll('nextjs-portal')) node.remove();
  }, { once: true });
})();
`;

/**
 * Storage seeding has to run before the app's own scripts, otherwise the
 * intro-motion overlay and the collapsed dock have already decided their state.
 */
function storageSeed(entries) {
  const lines = entries.map(
    ([key, value]) => `    try { sessionStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)}); } catch {}`,
  );
  return `(() => {\n${lines.join("\n")}\n})();`;
}

/* ------------------------------------------------------- shot inventory */

/**
 * Every entry is a real route of this app. `run` receives page-level verbs;
 * `expect` is the text that must be on screen when the shutter fires (a blank
 * or half-rendered capture then fails loudly instead of shipping).
 */
const SHOTS = [
  {
    prefix: "01",
    id: "01-borrower-profile-levels",
    viewport: "phone",
    route: "/borrower",
    expect: ["Tu camino de niveles"],
    alt: "Vista móvil del perfil de Carmen con su nivel actual y la escalera Tu camino de niveles en español claro.",
    async run(page) {
      await page.click("Negocio · Carmen", '[role="tab"]').catch(() => {});
      await page.js(`window.__showcase.scrollTo('#camino-niveles', 'start')`);
      await page.js(`window.__showcase.scrollBy(-40)`);
    },
  },
  {
    prefix: "02",
    id: "02-borrower-catalog-proposal",
    viewport: "phone",
    route: "/borrower/catalog",
    expect: ["Tu pedido", "Distribuidora Aurora"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('#propuesta-titulo', 'start')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
    },
  },
  {
    prefix: "03",
    id: "03-borrower-pact-confirm-modal",
    viewport: "phone",
    route: "/borrower/pact?stage=shipped",
    expect: ["¿Llegó tu pedido?", "Llegó bien, es lo que pedí"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('#confirmar', 'start')`);
      // A level-up celebration can already be open on this route. It is a real
      // dialog but the wrong one, so it is dismissed first and the shutter only
      // fires once the delivery-confirmation copy itself is on screen.
      // `page.js` wraps every snippet as `(() => { ... })()`, so this predicate
      // needs its own `return`: as a bare expression it evaluates to `undefined`
      // and the loop below reports a closed dialog even while one is open.
      const deliveryDialog = `return Array.from(document.querySelectorAll('[role="dialog"]')).some((node) => node.innerText.includes('¿Llegó tu pedido?'));`;
      // The level-up celebration opens on its own timer, so it can land before or
      // after this recipe starts. Each round clears it if present and then tries
      // the delivery button, until the delivery dialog itself is on screen.
      let opened = false;
      for (let round = 0; round < 12 && !opened; round += 1) {
        if (await page.js(deliveryDialog)) {
          opened = true;
          break;
        }
        if (await page.js(`return window.__showcase.seen('Subiste a Nivel');`)) {
          await page.js(`window.__showcase.click('Entendido', 'button')`).catch(() => {});
          await sleep(600);
          continue;
        }
        await page.js(`window.__showcase.click('Llegó bien, es lo que pedí', 'button')`).catch(() => {});
        await sleep(800);
        opened = await page.js(deliveryDialog);
      }
      if (!opened) throw new Error("the delivery-confirmation dialog never opened (level-up dialog or a disabled button blocked it)");
      // The celebration timer can still land after the delivery dialog opened.
      // Both are real dialogs, but only one belongs in this shot, so a late
      // level-up is dismissed before the shutter fires.
      if (await page.js(`return window.__showcase.seen('Subiste a Nivel');`)) {
        await page.js(`window.__showcase.click('Entendido', 'button')`).catch(() => {});
        await sleep(600);
      }
      await page.tap(`Array.from(document.querySelectorAll('[role="dialog"]')).find((node) => node.innerText.includes('¿Llegó tu pedido?')).scrollIntoView({block:'center',behavior:'instant'})`);
    },
  },
  {
    prefix: "04",
    id: "04-borrower-checkout-coco",
    viewport: "phone",
    route: "/borrower/checkout?tab=coco",
    expect: ["Cobro del cliente en piloto", "Pago Móvil vía Coco"],
    async run(page) {
      // `?tab=coco` opens the pilot rail selected on builds that support it; an
      // older build needs the tab chosen first, so both paths are handled.
      const railOpen = await page.js(`return window.__showcase.seen('Cobrar con Pago Móvil vía Coco');`);
      if (!railOpen) {
        await page.clickUntil(
          "Pago Móvil vía Coco",
          '[role="tab"]',
          `window.__showcase.seen('Cobrar con Pago Móvil vía Coco')`,
          { attempts: 12, readyTimeout: 3000 },
        );
      }
      await page.clickUntil(
        "Cobrar con Pago Móvil vía Coco",
        "button",
        `window.__showcase.seen('Cobro del cliente en piloto')`,
        { attempts: 24, readyTimeout: 3000 },
      );
      await page.js(`window.__showcase.scrollTo('Cobro del cliente en piloto', 'center')`);
    },
  },
  {
    prefix: "05",
    id: "05-borrower-daily-close",
    viewport: "phone",
    route: "/borrower/daily-close",
    expect: ["Cierre del día"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('Cierre del día', 'start')`);
    },
  },
  {
    prefix: "06",
    id: "06-borrower-restock",
    viewport: "phone",
    route: "/borrower/restock",
    expect: ["Apagar reposición automática"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('Apagar reposición automática', 'center')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
    },
  },
  {
    prefix: "07",
    id: "07-funder-marketplace",
    viewport: "desktop",
    route: "/funder",
    expect: ["Pacts disponibles", "Distribuidora Aurora"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('Pacts disponibles', 'start')`);
    },
  },
  {
    prefix: "08",
    id: "08-supplier-portal",
    viewport: "desktop",
    route: "/supplier",
    expect: ["Distribuidora Aurora"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('Pagado y en custodia', 'center')`);
      await page.js(`window.__showcase.scrollBy(-160)`);
    },
  },
  {
    prefix: "09",
    id: "09-officer-panel",
    viewport: "desktop",
    route: "/officer",
    expect: ["Confirmar términos", "Disputas abiertas"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('Disputas abiertas', 'start')`);
      await page.js(`window.__showcase.scrollBy(-180)`);
    },
  },
  {
    prefix: "10",
    id: "10-public-audit",
    viewport: "desktop",
    route: "/audit",
    expect: ["Verificar en cadena"],
    async run(page) {
      await page.clickUntil("Verificar", "button", `!window.__showcase.seen('Sin resultado todavía')`, {
        attempts: 24,
        readyTimeout: 3000,
      });
      await page.js(`window.__showcase.scrollTo('#verificador', 'start')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
      // Recorded, not inferred: what the real verifier actually answered.
      const verdict = await page.js(
        `const card = document.querySelector('#verificador'); const text = (card ? card.innerText : document.body.innerText).replace(/\\s+/g, ' '); return text.slice(0, 90);`,
      );
      return { audit: verdict };
    },
  },
  {
    prefix: "11",
    id: "11-profile-verify-level",
    viewport: "desktop",
    route: "/profile",
    expect: ["Verificar nivel directo en"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('#verificar-nivel', 'start')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
      const verdictExpr = `window.__showcase.seen('COINCIDE') || window.__showcase.seen('NO COINCIDE') || window.__showcase.seen('SIN VEREDICTO')`;
      let verdict = "";
      try {
        await page.clickUntil("Verificar nivel directo en", "button", verdictExpr, {
          attempts: 8,
          readyTimeout: 12500,
        });
        verdict = (await page.js(`return window.__showcase.seen('SIN VEREDICTO');`)) ? "live-error" : "live";
      } catch {
        warn("shot 11: browser-direct devnet verification answered nothing in 12 s");
      }
      if (verdict !== "live") {
        warn("shot 11: using the fixture verifier and logging the source as piloto");
        await page.clickUntil(
          "Probar con datos del fixture",
          "button",
          `window.__showcase.seen('COINCIDE')`,
          { attempts: 6, readyTimeout: 4000 },
        );
        verdict = "fixture";
      }
      await page.js(`window.__showcase.scrollTo('#verificar-nivel', 'start')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
      return { verifier: verdict };
    },
  },
  {
    prefix: "12",
    id: "12-money-trail-dock-release",
    viewport: "desktop",
    route: "/pact/1042",
    storage: [[DOCK_KEY, "open"]],
    expect: ["Rastro del dinero"],
    async run(page) {
      await page.js(`window.__showcase.scrollTo('#rastro', 'start')`);
      await page.js(`window.__showcase.scrollBy(-120)`);
      await page.waitFor(
        `Boolean(document.querySelector('[class*="dockHost"], [class*="dockPill"], [class*="moneyTrailDock"]'))`,
        { timeout: 8000, label: "floating money-trail dock" },
      );
    },
  },
];

/* ------------------------------------------------------------- runtime */

async function serverResponse(pathname) {
  try {
    const response = await fetch(`${BASE_URL}${pathname}`, { redirect: "manual" });
    return { status: response.status, ok: response.ok };
  } catch (cause) {
    return { status: 0, ok: false, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

async function assertServer() {
  const probe = await serverResponse("/borrower");
  if (!probe.ok) {
    throw new Error(
      [
        `The app is not answering at ${BASE_URL} (GET /borrower -> ${probe.status || probe.error}).`,
        "Start it first, on any free port:",
        "  pnpm --filter @fiapact/web build && pnpm --filter @fiapact/web start -- --port 3457",
        "  # or, for a quick pass:  pnpm --filter @fiapact/web dev -- --port 3457",
        "  SHOWCASE_BASE_URL=http://127.0.0.1:3457 node scripts/capture-showcase.mjs",
      ].join("\n"),
    );
  }
  const root = await serverResponse("/");
  if (!root.ok) {
    warn(`GET / -> ${root.status || root.error}. The landing route is not captured here, continuing.`);
  }
}

class Page {
  constructor(cdp, sessionId) {
    this.cdp = cdp;
    this.sessionId = sessionId;
  }

  async send(method, params) {
    return this.cdp.send(method, params, this.sessionId);
  }

  /** Evaluate an expression and return its JSON value. */
  async js(expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", {
      expression: `(() => { ${expression} })()`,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (exceptionDetails) {
      throw new Error(`Page script failed: ${exceptionDetails.text ?? "unknown"} — ${expression}`);
    }
    return result?.value;
  }

  /** Evaluate a bare expression (no wrapper) — used for statements with returns. */
  async tap(expression) {
    const { exceptionDetails } = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(`Page tap failed: ${exceptionDetails.text ?? "unknown"}`);
    return true;
  }

  async waitFor(expression, { timeout = 8000, label = "condition", interval = 120 } = {}) {
    const deadline = Date.now() + timeout;
    let lastError = null;
    while (Date.now() < deadline) {
      try {
        if (await this.js(`return ${expression};`)) return true;
      } catch (cause) {
        lastError = cause;
      }
      await sleep(interval);
    }
    throw new Error(`Timed out after ${timeout} ms waiting for ${label}${lastError ? ` (${lastError.message})` : ""}`);
  }

  async click(needle, selector) {
    const hit = await this.js(`return window.__showcase.click(${JSON.stringify(needle)}, ${JSON.stringify(selector ?? null)});`);
    if (!hit) throw new Error(`Could not find a clickable "${needle}"${selector ? ` matching ${selector}` : ""}`);
    return hit;
  }

  /**
   * Clicks a client-side control and waits for its observable effect, retrying a
   * few times. The retry exists for one honest reason: a capture can fire before
   * React has hydrated the button, in which case the first click is a no-op. It
   * never clicks again once the effect is already on screen.
   */
  async clickUntil(needle, selector, readyExpr, { attempts = 6, readyTimeout = 2500 } = {}) {
    let lastError = null;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (attempt > 1) {
        const alreadyDone = await this.js(`try { return Boolean(${readyExpr}); } catch { return false; }`);
        if (alreadyDone) return true;
      }
      await this.click(needle, selector);
      try {
        await this.waitFor(readyExpr, { timeout: readyTimeout, label: readyExpr });
        return true;
      } catch (cause) {
        lastError = cause;
        await sleep(250);
      }
    }
    throw lastError ?? new Error(`clicking "${needle}" never produced its effect`);
  }
}

async function captureShot(cdp, shot, options) {
  const view = shot.viewport === "phone" ? PHONE_VIEW : DESKTOP_VIEW;
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const page = new Page(cdp, sessionId);

  try {
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Emulation.setEmulatedMedia", {
      media: "screen",
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: view.width,
      height: view.height,
      deviceScaleFactor: view.deviceScaleFactor,
      mobile: view.mobile,
      screenWidth: view.width,
      screenHeight: view.height,
    });
    await page.send("Emulation.setTouchEmulationEnabled", {
      enabled: view.mobile,
      maxTouchPoints: view.mobile ? 5 : 1,
    });

    const storage = [[INTRO_KEY, "1"], ...(shot.storage ?? [])];
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: storageSeed(storage) });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_HELPERS });

    await page.send("Page.navigate", { url: `${BASE_URL}${shot.route}` });

    // Readiness invariant is "the product painted", not "the network went quiet":
    // a route that keeps retrying a rate-limited cluster or RPC can leave the
    // document in `loading` forever while the screen is already the real one.
    await page.waitFor(
      `Boolean(window.__showcase) && document.readyState !== 'loading' && document.body.innerText.trim().length > 120`,
      { timeout: 60000, label: "product ready (helpers + painted text)" },
    );
    // Fonts are a nicety: bound them so a pending webfont can never stall a shot.
    await page.js(
      `return Promise.race([document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : Promise.resolve(true), new Promise((done) => setTimeout(() => done(true), 3000))]);`,
    );
    await sleep(900);

    const extra = (await shot.run(page)) ?? {};
    await sleep(300);

    for (const needle of shot.expect) {
      const present = await page.js(`return window.__showcase.seen(${JSON.stringify(needle)});`);
      if (!present) throw new Error(`expected text not on screen: "${needle}"`);
    }

    const metrics = await page.js(`return window.__showcase.metrics();`);
    if (metrics.textLength < 200) {
      throw new Error(`suspiciously empty page (${metrics.textLength} chars of text)`);
    }
    if (metrics.scrollWidth > metrics.innerWidth + 1) {
      warn(
        `${shot.id}: horizontal overflow, scrollWidth ${metrics.scrollWidth} > viewport ${metrics.innerWidth}`,
      );
    }

    const { data } = await page.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const pngPath = join(options.pngDir, `${shot.id}.png`);
    writeFileSync(pngPath, Buffer.from(data, "base64"));
    const pngBytes = statSync(pngPath).size;

    const encoded = encode(pngPath, shot, options.cwebp);
    return {
      ...shot,
      ...encoded,
      pngBytes,
      metrics,
      extra,
      route: shot.route,
    };
  } finally {
    await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
  }
}

function encode(pngPath, shot, cwebp) {
  const outPath = join(OUT_DIR, `${shot.id}.webp`);
  if (!cwebp) {
    const pngOut = join(OUT_DIR, `${shot.id}.png`);
    spawnSync("cp", [pngPath, pngOut]);
    warn(`cwebp not found: kept ${shot.id}.png (unoptimized) and left the .webp slot empty`);
    const bytes = statSync(pngOut).size;
    return { file: `${shot.id}.png`, bytes, width: shot.viewport === "phone" ? PHONE_OUT.width : DESKTOP_OUT.width, height: shot.viewport === "phone" ? PHONE_OUT.height : DESKTOP_OUT.height, cwebp: false };
  }

  const budget = shot.viewport === "phone" ? PHONE_BUDGET : DESKTOP_BUDGET;
  const primary = shot.viewport === "phone" ? PHONE_OUT : DESKTOP_OUT;
  const attempts = shot.viewport === "phone" ? [primary, PHONE_OUT_SMALL] : [primary];
  let chosen = null;
  for (const size of attempts) {
    const run = spawnSync(
      cwebp,
      ["-q", "82", "-m", "6", "-resize", String(size.width), String(size.height), pngPath, "-o", outPath],
      { encoding: "utf8" },
    );
    if (run.status !== 0) {
      throw new Error(`cwebp failed for ${shot.id}: ${run.stderr || run.stdout}`);
    }
    const bytes = statSync(outPath).size;
    chosen = { width: size.width, height: size.height, bytes };
    if (bytes <= budget) break;
    warn(`${shot.id}: ${kb(bytes)} over the ${kb(budget)} budget at ${size.width}x${size.height}, retrying`);
  }
  return { file: `${shot.id}.webp`, cwebp: true, ...chosen };
}

/* ---------------------------------------------------------------- manifest */

/**
 * The manifest describes the whole gallery, but a partial run (`SHOWCASE_ONLY`)
 * only re-captures a subset. Entries for shots that were not captured in this
 * run are carried over unchanged instead of being dropped, so a targeted
 * re-capture never erases the shots it did not touch.
 */
function readExistingShots() {
  try {
    const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    return Array.isArray(raw.shots) ? raw.shots : [];
  } catch {
    return [];
  }
}

function writeManifest(results, sourceFor, { merge = false } = {}) {
  const captured = results.map((result) => ({
    id: result.id,
    file: result.file,
    route: result.route,
    viewport: result.viewport,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
    source: sourceFor(result),
    alt: result.alt,
  }));
  const carried = merge ? readExistingShots().filter((shot) => !captured.some((entry) => entry.id === shot.id)) : [];
  const shots = [...captured, ...carried].sort((left, right) => left.id.localeCompare(right.id));
  const manifest = {
    $comment:
      "Generated by apps/web/scripts/capture-showcase.mjs — real captures of the running app (spec 012 §3). Do not hand-edit.",
    baseUrl: BASE_URL,
    budgets: { phoneBytes: PHONE_BUDGET, desktopBytes: DESKTOP_BUDGET, totalBytes: TOTAL_BUDGET },
    shots,
    carriedOver: carried.length,
    totalBytes: shots.reduce((total, shot) => total + shot.bytes, 0),
  };
  mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/* ------------------------------------------------------------------- main */

async function main() {
  // An existing headless browser can be reused instead of spawning one. This is
  // the escape hatch for environments where a fresh `--headless` launch never
  // publishes its DevTools port, and it changes nothing about the capture itself.
  const ATTACH_URL = (process.env.SHOWCASE_CDP_URL ?? "").trim();
  const chrome = ATTACH_URL ? "(attached, not spawned)" : findChrome();
  const cwebp = findCwebp();
  if (!cwebp) warn("cwebp is not installed (brew install webp); output stays PNG and budgets will fail.");

  log(`server   ${BASE_URL}`);
  log(`chrome   ${chrome}`);
  if (ATTACH_URL) log(`cdp      ${ATTACH_URL}`);
  log(`cwebp    ${cwebp ?? "(missing)"}`);
  await assertServer();

  mkdirSync(OUT_DIR, { recursive: true });

  const selected = ONLY.length
    ? SHOTS.filter((shot) => ONLY.some((token) => shot.id === token || shot.prefix === token))
    : SHOTS;
  if (!selected.length) throw new Error(`SHOWCASE_ONLY matched no shot: ${ONLY.join(", ")}`);

  const profileDir = ATTACH_URL ? null : mkdtempSync(join(tmpdir(), "fiapact-showcase-profile-"));
  const pngDir = mkdtempSync(join(tmpdir(), "fiapact-showcase-png-"));
  const port = ATTACH_URL ? null : await freePort();
  if (profileDir) log(`profile  ${profileDir}`);

  const child = ATTACH_URL
    ? null
    : spawn(
        chrome,
        [
      "--headless",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--disable-component-update",
      "--force-color-profile=srgb",
      "--hide-scrollbars",
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let chromeStderr = "";
  child?.stderr.on("data", (chunk) => {
    chromeStderr += chunk.toString();
    if (chromeStderr.length > 20000) chromeStderr = chromeStderr.slice(-20000);
  });

  let cdp = null;
  const results = [];
  const failures = [];
  try {
    if (ATTACH_URL) {
      cdp = await Cdp.connect(ATTACH_URL);
    } else {
      const deadline = Date.now() + 20000;
      let version = null;
      while (Date.now() < deadline && !version) {
        try {
          const response = await fetch(`http://127.0.0.1:${port}/json/version`);
          if (response.ok) version = await response.json();
        } catch {
          await sleep(150);
        }
      }
      if (!version) throw new Error(`Chrome did not expose CDP on port ${port}. ${chromeStderr.slice(-800)}`);
      cdp = await Cdp.connect(version.webSocketDebuggerUrl);
    }

    for (const shot of selected) {
      process.stdout.write(`capture  ${shot.id} … `);
      try {
        const result = await captureShot(cdp, shot, { pngDir, cwebp });
        results.push(result);
        const budget = shot.viewport === "phone" ? PHONE_BUDGET : DESKTOP_BUDGET;
        const over = result.bytes > budget;
        log(
          `${result.width}x${result.height} · ${kb(result.bytes)}${over ? ` (OVER ${kb(budget)})` : ""} · scrollY ${result.metrics.scrollY}${result.extra && Object.keys(result.extra).length ? ` · ${JSON.stringify(result.extra)}` : ""}`,
        );
        if (over) failures.push(`${shot.id} exceeds its ${kb(budget)} budget (${kb(result.bytes)})`);
      } catch (cause) {
        log("FAILED");
        warn(`${shot.id}: ${cause instanceof Error ? cause.message : String(cause)}`);
        failures.push(`${shot.id}: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }
  } finally {
    cdp?.close();
    if (child) {
      child.kill("SIGTERM");
      await sleep(300);
      if (!child.killed) child.kill("SIGKILL");
    }
    for (const file of safeReaddir(pngDir)) {
      try {
        unlinkSync(join(pngDir, file));
      } catch {
        /* best effort on our own temp files */
      }
    }
    // Only the profile directory this run created is removed, and only here.
    if (profileDir) {
      try {
        rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        warn(`could not remove the throwaway profile at ${profileDir}; delete it manually`);
      }
    }
  }

  if (!results.length) {
    warn("no shot was captured");
    process.exit(1);
  }

  const detect = (await detectSource()).source;
  const forced = (process.env.SHOWCASE_MODE ?? "").trim();
  const sourceFor = (result) => {
    if (forced === "devnet" || forced === "piloto") return forced;
    // Shot 11 shows a verifier verdict, so its provenance is the verdict's own:
    // a fixture answer is never recorded as a cluster ("devnet") read.
    if (result.id === "11-profile-verify-level") return result.extra?.verifier === "live" ? "devnet" : "piloto";
    return detect;
  };

  // A filtered run must not shrink the gallery: keep the shots it did not touch.
  const manifest = writeManifest(results, sourceFor, { merge: ONLY.length > 0 });
  const total = manifest.totalBytes;

  log("");
  log(`files    ${results.length}/${SHOTS.length} written to apps/web/public/showcase`);
  if (manifest.carriedOver) log(`kept     ${manifest.carriedOver} previously captured shot(s) untouched`);
  log(`total    ${kb(total)} of ${kb(TOTAL_BUDGET)} budget`);
  log(`manifest apps/web/lib/landing/showcase-manifest.json`);
  for (const shot of manifest.shots) {
    log(`  ${shot.file.padEnd(38)} ${String(shot.width).padStart(4)}x${String(shot.height).padEnd(5)} ${kb(shot.bytes).padStart(9)}  ${shot.source}`);
  }

  if (total > TOTAL_BUDGET) failures.push(`gallery total ${kb(total)} exceeds ${kb(TOTAL_BUDGET)}`);
  if (results.length !== selected.length) failures.push(`${selected.length - results.length} shot(s) did not capture`);
  if (failures.length) {
    warn("");
    for (const failure of failures) warn(failure);
    process.exit(1);
  }
  log("");
  log(`all ${selected.length} shot(s) captured inside budget`);
}

function safeReaddir(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * The manifest `source` records what the app itself says it is reading: the
 * provenance pill on `/audit` ("En vivo" vs "Fixture").
 */
async function detectSource() {
  const response = await serverResponse("/audit");
  if (!response.ok) return { source: "piloto" };
  const html = await fetch(`${BASE_URL}/audit`).then((res) => res.text());
  if (/>En vivo</.test(html)) return { source: "devnet" };
  return { source: "piloto" };
}

main().catch((cause) => {
  warn(cause instanceof Error ? cause.message : String(cause));
  process.exit(1);
});
