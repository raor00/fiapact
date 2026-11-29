#!/usr/bin/env node
/**
 * record-demo.mjs — the automated, captioned demo video (spec 012 §7 assessment).
 *
 * Zero new dependencies on purpose: Node's built-in `fetch`/`WebSocket` drive a
 * headless Chrome over the DevTools Protocol, `Page.startScreencast` captures the
 * real compositor frames of this app, and the local `ffmpeg` encodes them.
 *
 * Why captions are drawn in the DOM and not by ffmpeg:
 * the verified local ffmpeg build has no `--enable-libfreetype` and no
 * `--enable-libass`, so `drawtext`/`subtitles` do not exist. Every caption, title
 * card and provenance chip is therefore injected into the recorded page as real
 * DOM, which is also why a caption can never drift from the frame it describes.
 *
 * Nothing here mocks a screen: every frame is a real route of this app in
 * `NEXT_PUBLIC_FIAPACT_MODE=fixture` + `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, driven
 * with real clicks, and the one beat that claims `Devnet` is the browser-direct
 * verifier on `/profile#verificar-nivel` (which calls devnet from the page).
 *
 * Usage (from `apps/web`, with a production server already answering):
 *
 *   NEXT_PUBLIC_FIAPACT_MODE=fixture NEXT_PUBLIC_SOLANA_CLUSTER=devnet \
 *     NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com \
 *     pnpm --filter @fiapact/web start -- --port 3105
 *
 *   node scripts/record-demo.mjs
 *
 * Env:
 *   DEMO_BASE_URL    target server (default http://127.0.0.1:3105)
 *   DEMO_OUT         output MP4 (default <repo>/dist/fiapact-demo-master.mp4)
 *   DEMO_FPS         output frame rate (default 30)
 *   DEMO_SPEED       hold multiplier for smoke runs (default 1 = the real take)
 *   DEMO_ONLY        comma/space separated beat ids, e.g. "title,hero,closing"
 *   DEMO_LIVE_URL    public demo URL for the closing card; omitted when unpublished
 *   DEMO_MERCHANT_ACCOUNT  real devnet MerchantProfile PDA for the verifier field
 *   DEMO_FRAMES_DIR  keep the captured JPEG frames in this directory
 *   CHROME_BIN       Chrome/Chromium binary (default: macOS Google Chrome, then PATH)
 *   FFMPEG_BIN       ffmpeg binary (default: `ffmpeg` on PATH)
 *
 * Guarantees:
 *   - One unique throwaway Chrome profile under the OS temp dir, removed at the
 *     end only if this process created it. Nothing else is ever deleted.
 *   - Every beat asserts the text it is supposed to show before its hold ends; a
 *     blank, loading or wrong screen fails the run instead of shipping a frame.
 *   - The output duration is the measured recording duration, never a guess.
 *   - No network egress other than this app's own routes and the single
 *     browser-direct devnet read on the proof beat. No mainnet, ever.
 */

import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(HERE, "..");
const REPO_ROOT = resolve(WEB_ROOT, "..", "..");

const BASE_URL = (process.env.DEMO_BASE_URL ?? "http://127.0.0.1:3105").replace(/\/+$/, "");
const OUT_PATH = resolve(process.env.DEMO_OUT ?? join(REPO_ROOT, "dist", "fiapact-demo-master.mp4"));
const FPS = Math.max(10, Math.min(60, Number(process.env.DEMO_FPS ?? 30) || 30));
const SPEED = Math.max(0.02, Number(process.env.DEMO_SPEED ?? 1) || 1);
const LIVE_URL = (process.env.DEMO_LIVE_URL ?? "").trim();
/**
 * Optional real devnet `MerchantProfile` PDA to point the browser verifier at.
 * The page's own prefilled value is the deploy's demo account, which on devnet has
 * no account of its own, so the read answers "SIN VEREDICTO". An address here is
 * typed into the app's visible field before the click, never substituted in the
 * verdict: if devnet does not corroborate it, the honest fallback is what records.
 */
const MERCHANT_ACCOUNT = (process.env.DEMO_MERCHANT_ACCOUNT ?? "").trim();
const KEEP_FRAMES = (process.env.DEMO_FRAMES_DIR ?? "").trim();
const FFMPEG = process.env.FFMPEG_BIN ?? "ffmpeg";
const ONLY = (process.env.DEMO_ONLY ?? "")
  .split(/[\s,]+/)
  .map((value) => value.trim())
  .filter(Boolean);

/** One viewport, 16:9, 720p — the geometry the whole take is designed for. */
const VIEW = { width: 1280, height: 720 };

const PROGRAM_ID = "2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G";
const REPO_URL = "github.com/raor00/fiapact";
const DISCLOSURE = "Solana Devnet · Piloto · personas y comercios ficticios · dólares digitales de prueba";

/** Captions and cards are injected; their height is reserved so nothing hides under them. */
const BAND_HEIGHT = 118;

/* ------------------------------------------------------------------ helpers */

const sleep = (ms) => new Promise((done) => setTimeout(done, Math.max(0, ms)));
const nowSeconds = () => Date.now() / 1000;

function log(...parts) {
  process.stdout.write(`${parts.join(" ")}\n`);
}

function warn(...parts) {
  process.stderr.write(`! ${parts.join(" ")}\n`);
}

function mb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

function findBinary(envName, candidates, names) {
  const explicit = (process.env[envName] ?? "").trim();
  if (explicit && existsSync(explicit)) return explicit;
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  for (const name of names) {
    const found = spawnSync("which", [name], { encoding: "utf8" });
    const path = found.status === 0 ? found.stdout.trim() : "";
    if (path && existsSync(path)) return path;
  }
  return null;
}

function findChrome() {
  const chrome = findBinary(
    "CHROME_BIN",
    [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ],
    ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"],
  );
  if (chrome) return chrome;
  throw new Error(
    "No Chrome/Chromium binary found. Install Google Chrome or point CHROME_BIN at one.",
  );
}

function findFfmpeg() {
  const ffmpeg = findBinary("FFMPEG_BIN", ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"], ["ffmpeg"]);
  if (ffmpeg) return ffmpeg;
  throw new Error("No ffmpeg binary found. Install it with Homebrew (`brew install ffmpeg`) or set FFMPEG_BIN.");
}

/* -------------------------------------------------------- CDP transport */

class Cdp {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #waiters = [];
  #handlers = [];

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
        for (const pending of this.#pending.values()) pending.reject(new Error("CDP socket closed"));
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
    for (const entry of this.#handlers) {
      if (entry.method !== message.method) continue;
      try {
        entry.handler(message.params ?? {}, message.sessionId);
      } catch (cause) {
        warn(`handler for ${message.method} threw: ${cause instanceof Error ? cause.message : cause}`);
      }
    }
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

  /** Subscribe to every event of one method; returns an unsubscribe function. */
  on(method, handler) {
    const entry = { method, handler };
    this.#handlers.push(entry);
    return () => {
      this.#handlers = this.#handlers.filter((item) => item !== entry);
    };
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
 * Injected into every document before the app's own scripts run.
 *
 * `window.__demo` is the only recording surface: caption band, provenance chip,
 * full-viewport cards, and the same DOM verbs the showcase capture uses (find by
 * visible text, click it, scroll it into the readable area).
 *
 * The overlay lives as a child of `<html>`, a sibling of `<body>`, so React never
 * reconciles it away during hydration or client-side navigation.
 */
const PAGE_HELPERS = String.raw`
(() => {
  const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const BAND = ${BAND_HEIGHT};
  const controls = () =>
    Array.from(document.querySelectorAll('button, [role="tab"], [role="button"], a, label, select, input'));

  const ACCENT = '#6ea8f7';
  const INK = '#f5f2ea';
  const MUTED = '#a8a49b';

  function shell() {
    let root = document.getElementById('__demo_root');
    if (root) return root;
    root = document.createElement('div');
    root.id = '__demo_root';
    root.setAttribute('data-demo-overlay', 'recorder');
    document.documentElement.appendChild(root);

    const style = document.createElement('style');
    style.id = '__demo_style';
    style.textContent = [
      '#__demo_zone{position:fixed;inset:auto 0 0 0;height:' + BAND + 'px;z-index:2147483000;pointer-events:none;display:flex;align-items:stretch;',
      'background:linear-gradient(180deg,rgba(6,6,8,0.72) 0%,rgba(6,6,8,0.96) 38%,#060608 100%);border-top:1px solid rgba(110,168,247,0.35);',
      'font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Geist,sans-serif;color:' + INK + ';opacity:0;transition:opacity 180ms ease}',
      '#__demo_zone[data-on="1"]{opacity:1}',
      '#__demo_zone .bar{display:flex;gap:20px;align-items:center;width:100%;padding:16px 30px 18px 26px;border-left:5px solid ' + ACCENT + '}',
      '#__demo_zone .txt{flex:1 1 auto;min-width:0}',
      '#__demo_zone .kick{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:' + ACCENT + ';font-weight:700;margin-bottom:6px}',
      '#__demo_zone .cap{font-size:21px;line-height:1.3;font-weight:600;letter-spacing:-.003em;text-wrap:pretty;max-width:1030px}',
      '#__demo_zone .chip{flex:0 0 auto;font-size:12px;letter-spacing:.1em;text-transform:uppercase;font-weight:700;color:#cfd8e6;',
      'border:1px solid rgba(255,255,255,0.22);border-radius:999px;padding:7px 13px;white-space:nowrap;background:rgba(255,255,255,0.05)}',
      '#__demo_zone .chip[data-live="1"]{color:#0d1117;background:' + ACCENT + ';border-color:' + ACCENT + '}',
      '#__demo_card{position:fixed;inset:0;z-index:2147483001;pointer-events:none;display:none;background:#08090c;color:' + INK + ';',
      'font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Geist,sans-serif;padding:74px 84px 62px;flex-direction:column;justify-content:space-between}',
      '#__demo_card[data-on="1"]{display:flex}',
      '#__demo_card .eyebrow{font-size:14px;letter-spacing:.22em;text-transform:uppercase;color:' + ACCENT + ';font-weight:700}',
      '#__demo_card h1{font-size:62px;line-height:1.02;letter-spacing:-.028em;margin:20px 0 0;max-width:1000px;font-weight:600}',
      '#__demo_card h1 em{font-style:normal;color:' + ACCENT + '}',
      '#__demo_card .sub{margin-top:20px;font-size:22px;line-height:1.4;color:#c9c5bc;max-width:940px}',
      '#__demo_card .rows{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:44px}',
      '#__demo_card .row{border-top:2px solid rgba(110,168,247,0.5);padding-top:16px}',
      '#__demo_card .val{font-size:44px;font-weight:600;letter-spacing:-.02em}',
      '#__demo_card .lab{font-size:17px;line-height:1.35;color:#b6b2a9;margin-top:8px;text-wrap:pretty}',
      '#__demo_card .lines{margin-top:34px;font-size:19px;line-height:1.7;color:#d6d2c9;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
      '#__demo_card .lines b{color:' + ACCENT + ';font-weight:600}',
      '#__demo_card .note{font-size:15px;color:' + MUTED + ';margin-top:22px}',
      '#__demo_card .foot{font-size:15px;letter-spacing:.04em;color:' + MUTED + ';border-top:1px solid rgba(255,255,255,0.12);padding-top:18px}',
      '#__demo_hide_next{display:block}',
      'nextjs-portal{display:none!important}',
    ].join('');
    document.documentElement.appendChild(style);

    const zone = document.createElement('div');
    zone.id = '__demo_zone';
    zone.innerHTML =
      '<div class="bar"><div class="txt"><div class="kick"></div><div class="cap"></div></div>' +
      '<div class="chip"></div></div>';
    root.appendChild(zone);

    const card = document.createElement('div');
    card.id = '__demo_card';
    root.appendChild(card);
    return root;
  }

  function el(selector) {
    return shell().querySelector(selector);
  }

  const api = {
    norm,
    /** Caption band: kicker, sentence, provenance chip. Empty text hides the band. */
    caption(kicker, text, chip, live) {
      shell();
      const zone = el('#__demo_zone');
      if (!text) {
        zone.setAttribute('data-on', '0');
        return true;
      }
      el('.kick').textContent = kicker || '';
      el('.cap').textContent = text;
      const chipNode = el('.chip');
      chipNode.textContent = chip || '';
      chipNode.style.display = chip ? '' : 'none';
      chipNode.setAttribute('data-live', live ? '1' : '0');
      zone.setAttribute('data-on', '1');
      return true;
    },
    /** Full-viewport title/closing card. The product keeps running underneath. */
    card(spec) {
      shell();
      const node = el('#__demo_card');
      const rows = Array.isArray(spec.rows) ? spec.rows : [];
      const lines = Array.isArray(spec.lines) ? spec.lines : [];
      node.innerHTML =
        '<div>' +
        '<div class="eyebrow">' + (spec.eyebrow || '') + '</div>' +
        '<h1>' + (spec.title || '') + '</h1>' +
        (spec.subtitle ? '<div class="sub">' + spec.subtitle + '</div>' : '') +
        (rows.length
          ? '<div class="rows">' +
            rows
              .map(
                (row) =>
                  '<div class="row"><div class="val">' + row.value + '</div><div class="lab">' + row.label + '</div></div>',
              )
              .join('') +
            '</div>'
          : '') +
        (lines.length ? '<div class="lines">' + lines.join('<br/>') + '</div>' : '') +
        (spec.note ? '<div class="note">' + spec.note + '</div>' : '') +
        '</div>' +
        '<div class="foot">' + (spec.footer || '') + '</div>';
      node.setAttribute('data-on', '1');
      el('#__demo_zone').setAttribute('data-on', '0');
      return true;
    },
    clearCard() {
      shell();
      el('#__demo_card').setAttribute('data-on', '0');
      return true;
    },
    text: (selector) => {
      const node = selector ? document.querySelector(selector) : document.documentElement;
      return norm(node ? node.innerText : '');
    },
    // The caption band and the cards live next to <body>, not inside it, so every
    // read starts at the document root and sees the product and the overlay.
    seen: (needle) => norm(document.documentElement.innerText).includes(norm(needle)),
    find(needle, selector) {
      const wanted = norm(needle).toLowerCase();
      const nodes = selector ? Array.from(document.querySelectorAll(selector)) : controls();
      return (
        nodes.find((node) => norm(node.textContent).toLowerCase() === wanted) ||
        nodes.find((node) => norm(node.textContent).toLowerCase().includes(wanted)) ||
        null
      );
    },
    /**
     * The innermost element whose text contains the needle. A plain find() over
     * every div matches an outer shell first, which scrolls to the top of the page
     * instead of to the sentence, so candidates that contain another candidate are
     * dropped.
     */
    findDeep(needle) {
      const wanted = norm(needle).toLowerCase();
      const nodes = Array.from(
        document.querySelectorAll('h1, h2, h3, h4, p, span, div, li, section, dd, dt'),
      ).filter((node) => norm(node.textContent).toLowerCase().includes(wanted));
      if (!nodes.length) return null;
      const innermost = nodes.filter((node) => !nodes.some((other) => other !== node && node.contains(other)));
      return innermost[0] || nodes[nodes.length - 1];
    },
    /** Scroll the target into the middle of the readable area, above the band. */
    scrollTo(needle, block) {
      const target =
        (needle.startsWith('#') || needle.startsWith('.') || needle.startsWith('[')
          ? document.querySelector(needle)
          : null) ||
        api.findDeep(needle) ||
        api.find(needle);
      if (!target) return false;
      target.scrollIntoView({ block: block || 'center', inline: 'nearest', behavior: 'smooth' });
      return true;
    },
    scrollTop(smooth) {
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
      return true;
    },
    scrollBy(dy, smooth) {
      window.scrollBy({ top: dy, behavior: smooth ? 'smooth' : 'instant' });
      return true;
    },
    click(needle, selector) {
      const target = api.find(needle, selector);
      if (!target) return false;
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      target.click();
      return true;
    },
    check(needle) {
      const label = api.find(needle, 'label');
      const input =
        (label && label.querySelector('input[type="checkbox"]')) ||
        Array.from(document.querySelectorAll('input[type="checkbox"]')).find(
          (node) => norm(node.closest('label')?.innerText).toLowerCase().includes(norm(needle).toLowerCase()),
        );
      if (!input) return false;
      if (!input.checked) input.click();
      return input.checked;
    },
    metrics: () => ({
      textLength: norm(document.documentElement.innerText).length,
      scrollY: Math.round(window.scrollY),
      innerHeight: window.innerHeight,
      title: document.title,
    }),
  };

  window.__demo = api;
  const boot = () => {
    try {
      if (!document.documentElement) return;
      shell();
    } catch {
      /* the overlay is retried on the next helper call */
    }
  };
  boot();
  document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
`;

/**
 * Seeding runs before the app's scripts: the intro overlay would otherwise cover
 * the first beat, and the money-trail dock must start closed.
 */
const STORAGE_SEED = `(() => {
  try {
    sessionStorage.setItem('fiapact.intro.seen', '1');
    sessionStorage.removeItem('fiapact.director');
  } catch {}
})();`;

/* ------------------------------------------------------- beat inventory */

/**
 * Every beat is a real route of this app. `holdMs` is the designed duration at
 * DEMO_SPEED=1 (total 124 s, the 2:04 cut in the submission audit); `expect` is
 * the text that must be on screen before the hold ends.
 */
const BEATS = [
  {
    id: "title",
    holdMs: 10000,
    async run(page) {
      await page.goto("/");
      await page.card({
        eyebrow: "Fiapact · demo · Solana devnet",
        title: "El fiado<br/>que <em>se paga solo</em>.",
        subtitle:
          "Un comercio pide la mercancía que necesita. El dinero va al proveedor y espera en custodia del programa hasta que la persona confirma que llegó bien.",
        rows: [
          { value: "87,3 %", label: "de los adultos tiene una cuenta" },
          { value: "13,8 %", label: "llegó a pedir a una institución formal" },
          { value: "25,6 %", label: "le pidió a un familiar o a un amigo" },
        ],
        note: "Banco Mundial, Global Findex 2024 (Venezuela). 41,2 % trabaja por su cuenta (ENCOVI 2024).",
        footer: DISCLOSURE,
      });
    },
    expect: ["87,3 %", "El fiado"],
  },
  {
    id: "hero",
    holdMs: 12000,
    async run(page) {
      await page.clearCard();
      await page.caption(
        "01 · la app",
        "Un Pact por comercio, nunca una bolsa común. El dinero va al proveedor y espera en custodia del programa hasta que la persona confirma la entrega.",
        "Piloto · Solana devnet",
      );
      await sleep(900);
      await page.scrollTo("En custodia del programa");
      await sleep(1400);
      await page.scrollTop(true);
    },
    expect: ["El fiado que", "custodia"],
  },
  {
    id: "catalog",
    holdMs: 14000,
    async run(page) {
      await page.goto("/borrower/catalog");
      await page.caption(
        "02 · pedido",
        "Carmen, comercio ficticio del piloto, pide 40 forros a Distribuidora Aurora: US$80,00. El monto va al proveedor, nunca en efectivo a sus manos.",
        "Piloto · dólares digitales de prueba",
      );
      await sleep(700);
      // A real click on the real quick-quantity chip: the total and the custody
      // sentence both change because the component recomputed them.
      await page.clickUntil("Cabe en tu tope", '[class*="quick"]', `window.__demo.seen('Total del pedido')`, {
        attempts: 3,
        readyTimeout: 4000,
      }).catch(() => warn("catalog: the quick-quantity chip was not clickable; holding the default 40 units"));
      await sleep(1000);
      await page.scrollTo("Solicitar este pedido");
    },
    expect: ["Distribuidora Aurora", "custodia del programa"],
  },
  {
    id: "officer-funder",
    holdMs: 12000,
    async run(page) {
      await page.goto("/officer");
      await page.caption(
        "03 · términos y fondeo",
        "Un oficial confirma los términos y mira las disputas abiertas. Ninguna decisión de crédito la toma un modelo.",
        "Piloto",
      );
      await sleep(600);
      await page.scrollTo("1 · Confirmar términos");
      await sleep(3600);
      await page.goto("/funder");
      await page.caption(
        "03 · fondeo",
        "Luis fondea un Pact con nombre y monto: dólares digitales de prueba, sin bolsa común. La persona individual queda solo en pantalla.",
        "Piloto",
      );
      await sleep(500);
      await page.scrollTo("Pacts disponibles");
    },
    expect: ["Pacts disponibles", "Solo pantalla"],
  },
  {
    id: "custody-release",
    holdMs: 16000,
    async run(page) {
      await page.goto("/supplier");
      await page.caption(
        "04 · custodia",
        "Aurora ve el dinero ya guardado en custodia del programa antes de despachar: primero el dinero, después la mercancía, nunca al revés.",
        "Piloto",
      );
      await sleep(600);
      await page.scrollTo("En custodia del programa");
      await sleep(3600);
      await page.goto("/borrower/pact?stage=shipped");
      await page.caption(
        "04 · entrega confirmada",
        "Carmen confirma que la mercancía llegó como la pidió. Hasta ese toque el dinero no se mueve: la liberación la pide la persona, no el comercio.",
        "Piloto",
      );
      await sleep(700);
      await page.scrollTo("#confirmar");
      await sleep(500);
      await page.ensureDeliveryModal();
      const reviewed = await page.reviewMerchandise();
      if (reviewed !== "checked") warn(`custody-release: the reviewed-merchandise checkbox is ${reviewed}`);
      await sleep(1400);
      await page.scrollDialogIntoView("¿Llegó tu pedido?");
    },
    expect: ["¿Llegó tu pedido?", "Confirma solo si revisaste la mercancía."],
  },
  {
    id: "checkout-close",
    holdMs: 14000,
    async run(page) {
      await page.goto("/borrower/checkout");
      await page.caption(
        "05 · cobro en la tienda",
        "Una venta de prueba se reparte sola: una parte abona el Pact. Este código no cobra nada de verdad; es la pantalla del cobro.",
        "Piloto",
      );
      await sleep(3200);
      await page.click("Pago Móvil vía Coco", '[role="tab"]').catch(() => warn("checkout: the Coco tab was not found"));
      await sleep(800);
      await page
        .clickUntil("Cobrar con Pago Móvil vía Coco", "button", `window.__demo.seen('Cobro del cliente en piloto')`, {
          attempts: 10,
          readyTimeout: 3500,
        })
        .catch(() => warn("checkout: the Coco payout button did not open its panel"));
      await page.caption(
        "05 · Pago Móvil vía Coco",
        "En el piloto la conciliación de Pago Móvil es manual: no se movieron bolívares reales. El pago al proveedor por Coco sigue bloqueado.",
        "Piloto · no se movieron bolívares",
      );
      await sleep(3400);
      await page.goto("/borrower/daily-close");
      await page.caption(
        "05 · cierre del día",
        "El día cierra con hora de Caracas y una sola fecha por jornada. Si el cierre se salta, la línea se pausa hasta que un oficial la reactiva.",
        "Piloto",
      );
      await sleep(600);
      await page.scrollTo("Cierre del día");
    },
    expect: ["Cierre del día", "Caracas"],
  },
  {
    id: "levels",
    holdMs: 12000,
    async run(page) {
      await page.goto("/borrower");
      await page.caption(
        "06 · niveles",
        "El nivel lo calcula el programa cuando el Pact se devuelve a tiempo. Los topes son valores de diseño del piloto; los niveles 4 y 5 siguen sin definir.",
        "Piloto · valor de diseño",
      );
      await sleep(700);
      await page.scrollTo("Tu camino de niveles");
    },
    expect: ["Tu camino de niveles", "Nivel 3"],
  },
  {
    id: "proof",
    holdMs: 22000,
    async run(page) {
      await page.goto("/profile");
      await page.caption(
        "07 · prueba en devnet",
        "El navegador lee el programa directo en devnet y recalcula el nivel del comercio, sin pasar por un servidor nuestro.",
        "Devnet · lectura del navegador",
        true,
      );
      await sleep(700);
      await page.scrollTo("#verificar-nivel");
      await sleep(600);

      // The verifier is the only beat that may claim `Devnet`, and only if the
      // page really answered with a verdict.
      const verdictExpr = `window.__demo.seen('COINCIDE') || window.__demo.seen('NO COINCIDE') || window.__demo.seen('SIN VEREDICTO')`;
      let verdict = "none";
      try {
        await page.clickUntil("Verificar nivel directo en", "button", verdictExpr, {
          attempts: 2,
          readyTimeout: 16000,
        });
        verdict = (await page.js(`return window.__demo.seen('SIN VEREDICTO');`)) ? "refused" : "verdict";
      } catch {
        verdict = "timeout";
      }
      if (verdict !== "verdict") {
        warn(`proof: the browser-direct devnet read answered ${verdict}; recording the labelled fixture path`);
        await page
          .clickUntil("Probar con datos del fixture", "button", `window.__demo.seen('COINCIDE')`, {
            attempts: 4,
            readyTimeout: 5000,
          })
          .catch(() => warn("proof: the fixture fallback did not answer either"));
        await sleep(1200);
        // The caption names the reason the page actually gave, not a nicer one.
        const reason =
          verdict === "timeout"
            ? "Devnet no contestó a tiempo"
            : "La consulta directa a devnet no cerró un veredicto con la cuenta de demostración";
        await page.caption(
          "07 · prueba del piloto",
          `${reason}, así que verás el resultado del piloto etiquetado como tal. La misma consulta queda a un clic para quien quiera repetirla en devnet.`,
          "Piloto · COINCIDE",
        );
      } else {
        await sleep(2600);
        await page.caption(
          "07 · prueba en devnet",
          "El navegador consultó devnet y el nivel coincide con la cuenta del programa. La auditoría pública repite la verificación desde los eventos.",
          "Devnet · lectura real del navegador",
          true,
        );
      }
      await sleep(1600);
      await page.scrollTo("#verificar-nivel");
      await sleep(3600);

      await page.goto("/audit");
      await page.caption(
        "07 · auditoría pública",
        "La página recalcula los totales desde los eventos del programa y los compara con la cuenta. Si no coincide, lo dice.",
        "Piloto",
      );
      await sleep(700);
      await page
        .clickUntil("Verificar", "button", `!window.__demo.seen('Sin resultado todavía')`, {
          attempts: 6,
          readyTimeout: 12000,
        })
        .catch(() => warn("audit: the verifier did not produce a report"));
      await sleep(1200);
      await page.scrollTo("#verificador");
      // The audit page prints its own provenance pill; the chip only claims a
      // cluster read when that pill does.
      const liveAudit = await page.js(
        `return document.documentElement.innerHTML.includes('>En vivo<');`,
      );
      await page.caption(
        "07 · auditoría pública",
        "La página recalcula los totales desde los eventos del programa y los compara con la cuenta. Si no coincide, lo dice.",
        liveAudit ? "Devnet · lectura del clúster" : "Piloto · recálculo desde eventos",
        Boolean(liveAudit),
      );
    },
    expect: ["Verificar en cadena"],
  },
  {
    id: "closing",
    holdMs: 12000,
    async run(page) {
      const lines = [
        `Programa en devnet: <b>${PROGRAM_ID}</b>`,
        `Repositorio: <b>${REPO_URL}</b>`,
        LIVE_URL ? `Demo en vivo: <b>${LIVE_URL}</b>` : "Demo en vivo: se publica antes del envío",
      ];
      await page.card({
        eyebrow: "Fiapact · Solana devnet",
        title: "El fiado<br/>que <em>se paga solo</em>.",
        rows: [
          { value: "23", label: "instrucciones en el programa" },
          { value: "29", label: "eventos auditables" },
          { value: "31", label: "pruebas en verde" },
        ],
        lines,
        footer: `${DISCLOSURE} · producción requiere un socio licenciado`,
      });
    },
    expect: [PROGRAM_ID, REPO_URL],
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

/** Every route the take visits, warmed once so no beat records a cold request. */
const ROUTES = [
  "/",
  "/borrower",
  "/borrower/catalog",
  "/borrower/checkout",
  "/borrower/daily-close",
  "/borrower/pact?stage=shipped",
  "/profile",
  "/audit",
  "/officer",
  "/funder",
  "/supplier",
];

async function assertServer() {
  for (const pathname of ROUTES) {
    const probe = await serverResponse(pathname);
    if (!probe.ok) {
      throw new Error(
        [
          `The app is not answering at ${BASE_URL} (GET ${pathname} -> ${probe.status || probe.error}).`,
          "Start a production build in fixture mode on that port first:",
          "  NEXT_PUBLIC_FIAPACT_MODE=fixture NEXT_PUBLIC_SOLANA_CLUSTER=devnet \\",
          "  NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com \\",
          "  NEXT_PUBLIC_FIAPACT_PROGRAM_ID=" + PROGRAM_ID + " \\",
          "  pnpm --filter @fiapact/web start -- --port 3105",
          "  node apps/web/scripts/record-demo.mjs",
        ].join("\n"),
      );
    }
  }
}

class Page {
  constructor(cdp, sessionId) {
    this.cdp = cdp;
    this.sessionId = sessionId;
  }

  send(method, params) {
    return this.cdp.send(method, params, this.sessionId);
  }

  /** Evaluate a statement block (`(() => { ... })()`), returning its JSON value. */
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

  /** Evaluate a bare expression (no statement wrapper) — used for expressions with returns. */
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
    throw new Error(
      `Timed out after ${timeout} ms waiting for ${label}${lastError ? ` (${lastError.message})` : ""}`,
    );
  }

  /**
   * Full document load of one route, then the readiness invariant.
   *
   * `Page.navigate` resolves before the new document commits, so the readiness
   * check cannot run against whatever document happens to be there: every
   * navigation carries its own throwaway query token and the wait only passes once
   * the commit document (the one that echoes the token) reports `complete`, which
   * is also when its stylesheets have been applied. Without this a beat could act
   * on the previous page and the next navigation could abort an in-flight load.
   */
  async goto(route) {
    const token = `take-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    const url = `${BASE_URL}${route}${route.includes("?") ? "&" : "?"}__take=${token}`;
    await this.send("Page.navigate", { url });
    await this.waitFor(
      `location.search.includes(${JSON.stringify(token)}) &&
       document.readyState === 'complete' &&
       document.styleSheets.length > 0 &&
       Boolean(window.__demo) &&
       document.documentElement.innerText.trim().length > 120`,
      { timeout: 45000, label: `document ready at ${route}` },
    );
    await this.replayCaption().catch(() => {});
    await this.js(
      `return Promise.race([
        document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : Promise.resolve(true),
        new Promise((done) => setTimeout(() => done(true), 2500)),
      ]);`,
    );
    await sleep(450);
    return route;
  }

  caption(kicker, text, chip, live) {
    this.lastCaption = { kicker, text, chip: chip ?? null, live: Boolean(live) };
    return this.js(
      `return window.__demo.caption(${JSON.stringify(kicker)}, ${JSON.stringify(text)}, ${JSON.stringify(
        chip ?? null,
      )}, ${live ? "true" : "false"});`,
    );
  }

  /** Re-applies the caption that is already on screen, after the document changed. */
  async replayCaption() {
    if (!this.lastCaption || !this.lastCaption.text) return false;
    const { kicker, text, chip, live } = this.lastCaption;
    return this.js(
      `return window.__demo.caption(${JSON.stringify(kicker)}, ${JSON.stringify(text)}, ${JSON.stringify(
        chip,
      )}, ${live ? "true" : "false"});`,
    );
  }

  card(spec) {
    return this.js(`return window.__demo.card(${JSON.stringify(spec)});`);
  }

  clearCard() {
    return this.js(`return window.__demo.clearCard();`);
  }

  seen(needle) {
    return this.js(`return window.__demo.seen(${JSON.stringify(needle)});`);
  }

  /**
   * Types into a controlled input the way a person would. `Input.insertText` goes
   * through the input pipeline (real beforeinput/input events), which is what a
   * React controlled field listens to; setting `.value` from a page script only
   * moves the DOM value and leaves the component state behind.
   */
  async fill(selector, value) {
    const focused = await this.js(`
      const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return false;
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
      node.focus();
      node.select();
      return document.activeElement === node;
    `);
    if (!focused) throw new Error(`could not focus ${selector}`);
    await this.send("Input.insertText", { text: value });
    await sleep(220);
    const actual = await this.js(`return document.querySelector(${JSON.stringify(selector)}).value;`);
    if (actual !== value) throw new Error(`${selector} still shows "${actual}" after typing`);
    return true;
  }

  scrollTo(needle) {
    return this.js(`return window.__demo.scrollTo(${JSON.stringify(needle)});`);
  }

  scrollTop(smooth) {
    return this.js(`return window.__demo.scrollTop(${smooth ? "true" : "false"});`);
  }

  async click(needle, selector) {
    const hit = await this.js(
      `return window.__demo.click(${JSON.stringify(needle)}, ${JSON.stringify(selector ?? null)});`,
    );
    if (!hit) throw new Error(`no control matching "${needle}"${selector ? ` in ${selector}` : ""}`);
    return true;
  }

  /**
   * Clicks a client-side control and waits for its observable effect, retrying for
   * one honest reason only: a click can fire before React hydrated the control, in
   * which case the first one is a no-op. It never re-clicks what already happened.
   */
  async clickUntil(needle, selector, readyExpr, { attempts = 6, readyTimeout = 3000 } = {}) {
    let lastError = null;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (attempt > 1) {
        const alreadyDone = await this.js(`try { return Boolean(${readyExpr}); } catch { return false; }`);
        if (alreadyDone) return true;
      }
      try {
        await this.click(needle, selector);
      } catch (cause) {
        lastError = cause;
        await sleep(300);
        continue;
      }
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

  scrollDialogIntoView(needle) {
    return this.tap(
      `Array.from(document.querySelectorAll('[role="dialog"]')).filter((node) => node.innerText.includes(${JSON.stringify(
        needle,
      )})).forEach((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' })); true`,
    );
  }

  /** Predicate source: a Radix dialog whose own text contains the needle is open. */
  static #dialogHas(needle) {
    return `Array.from(document.querySelectorAll('[role="dialog"]')).some((node) => node.innerText.includes(${JSON.stringify(
      needle,
    )}))`;
  }

  /** Closes the level-up celebration if it is the dialog on screen. */
  async dismissLevelUp() {
    return this.js(`
      const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find((node) =>
        node.innerText.includes('Subiste a Nivel'),
      );
      if (!dialog) return false;
      const buttons = Array.from(dialog.querySelectorAll('button'));
      const close = buttons[buttons.length - 1];
      if (!close) return false;
      close.click();
      return true;
    `);
  }

  /**
   * Opens the M1 delivery dialog and holds it open.
   *
   * The level-up celebration mounts on its own timer on this route and, being a
   * second Radix dialog, dismisses whatever was open. So the opening is not a
   * single click: it repeats until the delivery dialog has *stayed* open for a
   * stabilization window. Nothing is invented — the celebration is a real product
   * moment, it simply belongs to a different beat.
   */
  async ensureDeliveryModal({ timeoutMs = 14000, stableMs = 2600 } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await this.dismissLevelUp()) {
        await sleep(500);
        continue;
      }
      const open = await this.js(`return ${Page.#dialogHas("¿Llegó tu pedido?")};`);
      if (!open) {
        await this.js(`return window.__demo.click('Llegó bien, es lo que pedí', 'button');`).catch(() => {});
        await sleep(600);
        continue;
      }
      await sleep(stableMs);
      if (await this.dismissLevelUp()) {
        await sleep(400);
        continue;
      }
      if (await this.js(`return ${Page.#dialogHas("¿Llegó tu pedido?")};`)) return true;
    }
    throw new Error("the delivery-confirmation dialog never stayed open");
  }

  /** Ticks the reviewed-merchandise checkbox inside the delivery dialog. */
  async reviewMerchandise() {
    return this.js(`
      const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find((node) =>
        node.innerText.includes('¿Llegó tu pedido?'),
      );
      if (!dialog) return 'no-dialog';
      const box = dialog.querySelector('input[type="checkbox"]');
      if (!box) return 'no-checkbox';
      if (!box.checked) box.click();
      return box.checked ? 'checked' : 'unchecked';
    `);
  }
}

/* ----------------------------------------------------------- screencast */

class FrameRecorder {
  constructor(cdp, page, framesDir) {
    this.cdp = cdp;
    this.page = page;
    this.framesDir = framesDir;
    this.frames = [];
    this.bytes = 0;
    this.startedAt = 0;
    this.stoppedAt = 0;
    this.unsubscribe = null;
  }

  async start() {
    mkdirSync(this.framesDir, { recursive: true });
    this.unsubscribe = this.cdp.on("Page.screencastFrame", (params, sessionId) => {
      if (sessionId !== this.page.sessionId) return;
      const index = this.frames.length + 1;
      const file = `f-${String(index).padStart(6, "0")}.jpg`;
      try {
        const bytes = Buffer.from(params.data ?? "", "base64");
        writeFileSync(join(this.framesDir, file), bytes);
        this.bytes += bytes.length;
        this.frames.push({ file, t: Number(params.metadata?.timestamp ?? nowSeconds()) });
      } catch (cause) {
        warn(`frame ${file} could not be written: ${cause instanceof Error ? cause.message : cause}`);
      }
      this.page.send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
    });
    this.startedAt = nowSeconds();
    await this.page.send("Page.startScreencast", {
      format: "jpeg",
      quality: 92,
      maxWidth: VIEW.width,
      maxHeight: VIEW.height,
      everyNthFrame: 1,
    });
  }

  async stop() {
    this.stoppedAt = nowSeconds();
    await this.page.send("Page.stopScreencast").catch(() => {});
    this.unsubscribe?.();
    return {
      frames: this.frames,
      bytes: this.bytes,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
    };
  }
}

/**
 * Lays the captured frames out as an exact constant-frame-rate image sequence.
 *
 * Screencast frames arrive only when the compositor produced a new image, so each
 * frame owns the span until the next one. Every output slot is materialized as a
 * hard link to the frame that covers it: nothing is re-encoded twice, the sequence
 * is gap-free, and `-framerate` on the image2 demuxer then gives the exact
 * duration instead of a guess. (The `concat` demuxer was tried first and produced
 * a picture track longer than the durations it was given.)
 */
function buildSlotSequence(frames, startedAt, stoppedAt, fps, slotsDir, framesDir) {
  if (!frames.length) throw new Error("no screencast frame was captured");
  mkdirSync(slotsDir, { recursive: true });
  const duration = Math.max(0.2, stoppedAt - startedAt);
  const total = Math.max(1, Math.round(duration * fps));
  let cursor = 0;
  for (let slot = 0; slot < total; slot += 1) {
    const t = startedAt + slot / fps;
    while (cursor + 1 < frames.length && frames[cursor + 1].t <= t) cursor += 1;
    const target = join(slotsDir, `slot-${String(slot + 1).padStart(6, "0")}.jpg`);
    linkFrame(join(framesDir, frames[cursor].file), target);
  }
  return { total, duration };
}

/** Hard link when the filesystem allows it, copy otherwise. Never rewrites pixels. */
function linkFrame(sourcePath, targetPath) {
  try {
    linkSync(sourcePath, targetPath);
    return;
  } catch {
    copyFileSync(sourcePath, targetPath);
  }
}

function encode(ffmpeg, pattern) {
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "image2",
    "-framerate",
    String(FPS),
    "-i",
    pattern,
    "-f",
    "lavfi",
    "-i",
    "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-vf",
    // The screencast frames are full-range JPEG, so the range has to be stated
    // explicitly: `format=yuv420p` alone still yields `yuvj420p` on this build.
    `scale=${VIEW.width}:${VIEW.height}:in_range=full:out_range=tv:force_original_aspect_ratio=decrease,` +
      `pad=${VIEW.width}:${VIEW.height}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
    "-color_range",
    "tv",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "64k",
    "-shortest",
    "-movflags",
    "+faststart",
    OUT_PATH,
  ];
  const run = spawnSync(ffmpeg, args, { encoding: "utf8" });
  if (run.status !== 0) {
    throw new Error(`ffmpeg exited ${run.status}: ${(run.stderr || run.stdout || "").slice(-2000)}`);
  }
  return args;
}

function probe(ffmpeg) {
  const ffprobe = ffmpeg.replace(/ffmpeg$/, "ffprobe");
  const run = spawnSync(
    existsSync(ffprobe) ? ffprobe : "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,duration,bit_rate",
      "-show_entries",
      "format=duration,size,bit_rate",
      "-of",
      "json",
      OUT_PATH,
    ],
    { encoding: "utf8" },
  );
  if (run.status !== 0) return { error: (run.stderr || "").slice(-500) };
  try {
    return JSON.parse(run.stdout);
  } catch {
    return { error: "ffprobe output was not JSON" };
  }
}

/* ------------------------------------------------------------------- main */

async function main() {
  const chrome = findChrome();
  const ffmpeg = findFfmpeg();

  log(`server   ${BASE_URL}`);
  log(`chrome   ${chrome}`);
  log(`ffmpeg   ${ffmpeg}`);
  log(`output   ${OUT_PATH}`);
  log(`fps      ${FPS}${SPEED === 1 ? "" : ` · speed ${SPEED} (smoke run, not the real take)`}`);
  await assertServer();

  const selected = ONLY.length
    ? BEATS.filter((beat) => ONLY.some((token) => beat.id === token))
    : BEATS;
  if (!selected.length) throw new Error(`DEMO_ONLY matched no beat: ${ONLY.join(", ")}`);

  const totalHolds = selected.reduce((sum, beat) => sum + beat.holdMs, 0) * SPEED;
  log(`plan     ${selected.length} beat(s) · ${(totalHolds / 1000).toFixed(1)} s of holds\n`);

  const profileDir = mkdtempSync(join(tmpdir(), "fiapact-demo-profile-"));
  const framesDir = KEEP_FRAMES
    ? resolve(KEEP_FRAMES)
    : mkdtempSync(join(tmpdir(), "fiapact-demo-frames-"));
  const port = await freePort();

  const child = spawn(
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
      "--disable-features=CalculateNativeWinOcclusion",
      "--force-color-profile=srgb",
      "--hide-scrollbars",
      "--autoplay-policy=no-user-gesture-required",
      `--window-size=${VIEW.width},${VIEW.height}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let chromeStderr = "";
  child.stderr.on("data", (chunk) => {
    chromeStderr += chunk.toString();
    if (chromeStderr.length > 20000) chromeStderr = chromeStderr.slice(-20000);
  });

  let cdp = null;
  const results = [];
  const failures = [];
  let capture = null;

  try {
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

    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const attached = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(cdp, attached.sessionId);

    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Page.bringToFront").catch(() => {});
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
    await page.send("Emulation.setEmulatedMedia", {
      media: "screen",
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: VIEW.width,
      height: VIEW.height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: VIEW.width,
      screenHeight: VIEW.height,
    });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STORAGE_SEED });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_HELPERS });

    await page.goto("/");
    await sleep(1200);

    const recorder = new FrameRecorder(cdp, page, framesDir);
    await recorder.start();

    for (const beat of selected) {
      const startedAt = Date.now();
      process.stdout.write(`beat     ${beat.id} … `);
      const beatFailures = [];
      try {
        await beat.run(page, { live: LIVE_URL });
        for (const needle of beat.expect ?? []) {
          const present = await page.seen(needle);
          if (!present) beatFailures.push(`expected text not on screen: "${needle}"`);
        }
        const metrics = await page.js(`return window.__demo.metrics();`);
        if (metrics.textLength < 200) beatFailures.push(`suspiciously empty page (${metrics.textLength} chars)`);
      } catch (cause) {
        beatFailures.push(cause instanceof Error ? cause.message : String(cause));
      }
      const planned = beat.holdMs * SPEED;
      const spent = Date.now() - startedAt;
      await sleep(planned - spent);
      const actual = Date.now() - startedAt;
      results.push({ id: beat.id, plannedMs: Math.round(planned), actualMs: actual, ok: !beatFailures.length });
      if (beatFailures.length) {
        log(`FAILED (${(actual / 1000).toFixed(1)} s)`);
        for (const failure of beatFailures) warn(`${beat.id}: ${failure}`);
        failures.push(...beatFailures.map((failure) => `${beat.id}: ${failure}`));
      } else {
        log(`ok (${(actual / 1000).toFixed(1)} s)`);
      }
    }

    capture = await recorder.stop();
  } catch (cause) {
    failures.push(cause instanceof Error ? cause.message : String(cause));
    warn(cause instanceof Error ? cause.message : String(cause));
  } finally {
    cdp?.close();
    if (child) {
      child.kill("SIGTERM");
      await sleep(400);
      if (!child.killed) child.kill("SIGKILL");
    }
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      warn(`could not remove the throwaway profile at ${profileDir}`);
    }
  }

  if (!capture || !capture.frames.length) {
    warn("no frames were captured; nothing was encoded");
    process.exit(1);
  }

  const slotsDir = join(framesDir, "slots");
  const { total, duration } = buildSlotSequence(
    capture.frames,
    capture.startedAt,
    capture.stoppedAt,
    FPS,
    slotsDir,
    framesDir,
  );

  log("");
  log(`frames   ${capture.frames.length} JPEG (${mb(capture.bytes)}) · ${total} output slots · ${duration.toFixed(2)} s`);
  encode(ffmpeg, join(slotsDir, "slot-%06d.jpg"));

  const size = statSync(OUT_PATH).size;
  const info = probe(ffmpeg);
  const video = (info.streams ?? []).find((stream) => stream.codec_type === "video") ?? null;
  const audio = (info.streams ?? []).find((stream) => stream.codec_type === "audio") ?? null;
  const formatDuration = Number(info.format?.duration ?? duration);

  if (!KEEP_FRAMES) {
    try {
      rmSync(framesDir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      warn(`frames kept at ${framesDir}`);
    }
  } else {
    log(`frames   kept at ${framesDir}`);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    server: BASE_URL,
    file: OUT_PATH,
    bytes: size,
    fps: FPS,
    speed: SPEED,
    durationSeconds: Number(formatDuration.toFixed(3)),
    recordedSeconds: Number(duration.toFixed(3)),
    frames: capture.frames.length,
    beats: results,
    video: video
      ? {
          codec: video.codec_name,
          width: video.width,
          height: video.height,
          pixFmt: video.pix_fmt,
          frameRate: video.r_frame_rate,
          bitRate: Number(video.bit_rate ?? 0),
        }
      : null,
    audio: audio ? { codec: audio.codec_name, bitRate: Number(audio.bit_rate ?? 0) } : null,
    failures,
  };
  writeFileSync(OUT_PATH.replace(/\.mp4$/, ".report.json"), `${JSON.stringify(report, null, 2)}\n`);

  log("");
  log(`mp4      ${OUT_PATH}`);
  log(`size     ${mb(size)}`);
  log(
    `video    ${video ? `${video.codec_name} ${video.width}x${video.height} ${video.pix_fmt} @ ${video.r_frame_rate}` : "MISSING"}`,
  );
  log(`audio    ${audio ? `${audio.codec_name} (silent) @ ${Math.round(Number(audio.bit_rate ?? 0) / 1000)} kb/s` : "MISSING"}`);
  log(`duration ${Number(formatDuration).toFixed(2)} s`);

  if (!video) failures.push("the encoded file has no video stream");
  if (video && (video.width !== VIEW.width || video.height !== VIEW.height)) {
    failures.push(`expected ${VIEW.width}x${VIEW.height}, got ${video.width}x${video.height}`);
  }
  if (video && video.codec_name !== "h264") failures.push(`expected h264, got ${video.codec_name}`);
  if (Number(formatDuration) >= 180) failures.push(`duration ${Number(formatDuration).toFixed(1)} s is over the 180 s hard cap`);

  if (failures.length) {
    warn("");
    for (const failure of failures) warn(failure);
    process.exit(1);
  }
  log("");
  log(`done: ${Number(formatDuration).toFixed(1)} s, ${mb(size)}, every beat verified on screen`);
}

main().catch((cause) => {
  warn(cause instanceof Error ? cause.message : String(cause));
  process.exit(1);
});
