#!/usr/bin/env node
/**
 * record-demo-narrated.mjs — ElevenLabs-narrated commercial Fiapact demo video.
 *
 * - Reads ELEVENLABS_API_KEY from env or apps/web/.env.local (never logged).
 * - Uses Rafael's cloned ElevenLabs voice (mxfnT7ZdnXVUiapCJnjq) by default.
 * - Generates one studio MP3 per beat with eleven_multilingual_v2, measures each
 *   exact duration via ffprobe, and holds every browser beat to match the voice
 *   to the millisecond (plus a crisp 450 ms breathing pause).
 * - Renders bold Outfit commercial subtitles in a centered floating obsidian pill
 *   chunked sentence-by-sentence in sync with the audio, plus Outfit opening and
 *   closing cards with the real Fiapact A2 Bucle SVG mark.
 * - Records the running Next.js app over headless Chrome CDP and muxes crisp
 *   128 kbps AAC narration into dist/fiapact-demo-narrated.mp4.
 */

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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

const BASE_URL = (process.env.DEMO_BASE_URL ?? "http://127.0.0.1:3194").replace(/\/+$/, "");
const LIVE_URL = (process.env.DEMO_LIVE_URL ?? "https://fiapact.vercel.app").trim();
const OUT_PATH = resolve(process.env.DEMO_OUT ?? join(REPO_ROOT, "dist", "fiapact-demo-narrated.mp4"));
const VOICE_ID = (process.env.ELEVENLABS_VOICE_ID ?? "mxfnT7ZdnXVUiapCJnjq").trim();
const MODEL_ID = (process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2").trim();
const FPS = 30;
const VIEW = { width: 1280, height: 720 };
const PROGRAM_ID = "2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G";
const REPO_URL = "github.com/raor00/fiapact";

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const log = (...p) => process.stdout.write(`${p.join(" ")}\n`);
const warn = (...p) => process.stderr.write(`! ${p.join(" ")}\n`);

function loadElevenLabsKey() {
  if (process.env.ELEVENLABS_API_KEY?.trim()) return process.env.ELEVENLABS_API_KEY.trim();
  const envPath = join(WEB_ROOT, ".env.local");
  if (!existsSync(envPath)) return "";
  const txt = readFileSync(envPath, "utf8");
  const m = txt.match(/^ELEVENLABS_API_KEY=(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
}

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error("Chrome binary not found");
}

function probeDurationSec(filePath) {
  const r = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffprobe failed on ${filePath}: ${r.stderr}`);
  return parseFloat(r.stdout.trim());
}

const TTS_CACHE_DIR = resolve(process.env.TTS_CACHE_DIR ?? join(tmpdir(), "fiapact-tts-cache"));

async function synthesizeBeatAudio(apiKey, text, outMp3) {
  mkdirSync(TTS_CACHE_DIR, { recursive: true });
  const cacheKey = createHash("sha256")
    .update(`${VOICE_ID}|${MODEL_ID}|${text}`)
    .digest("hex")
    .slice(0, 20);
  const cachedMp3 = join(TTS_CACHE_DIR, `${cacheKey}.mp3`);
  if (existsSync(cachedMp3) && statSync(cachedMp3).size > 2000) {
    copyFileSync(cachedMp3, outMp3);
    const dur = probeDurationSec(outMp3);
    return { bytes: statSync(outMp3).size, durationSec: dur, cached: true };
  }
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        model_id: MODEL_ID,
        voice_settings: {
          stability: 0.48,
          similarity_boost: 0.78,
          style: 0.22,
          use_speaker_boost: true,
        },
      }),
    },
  );
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`ElevenLabs TTS failed (HTTP ${res.status}): ${body}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(cachedMp3, buf);
  copyFileSync(cachedMp3, outMp3);
  const dur = probeDurationSec(outMp3);
  return { bytes: buf.byteLength, durationSec: dur, cached: false };
}

/** Split narration into crisp 1-2 line commercial subtitle chunks weighted by word count. */
function buildSubtitleChunks(narration, durationMs) {
  const rawSentences = narration
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = [];
  for (const sentence of rawSentences) {
    const words = sentence.split(/\s+/);
    if (words.length <= 13) {
      chunks.push(sentence);
    } else {
      const mid = Math.ceil(words.length / 2);
      chunks.push(words.slice(0, mid).join(" "));
      chunks.push(words.slice(mid).join(" "));
    }
  }
  const weights = chunks.map((c) => Math.max(4, c.replace(/\s+/g, "").length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return chunks.map((text, idx) => {
    const ms =
      idx === chunks.length - 1
        ? Math.max(400, durationMs - cursor)
        : Math.round((weights[idx] / totalWeight) * durationMs);
    const entry = { text, startMs: cursor, durationMs: ms };
    cursor += ms;
    return entry;
  });
}

const FIAPACT_SVG = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="18" fill="#0E0E10"/><rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1.5"/><path d="M25 50V22C25 15.925 29.925 11 36 11C42.075 11 47 15.925 47 22V28" stroke="#9945FF" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M40.5 23.5L47 30L53.5 23.5" stroke="#9945FF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="14" y="27.5" width="21" height="5" rx="2.5" fill="#19C3D6"/><rect x="14" y="36" width="21" height="5" rx="2.5" fill="#14F195"/></svg>`;

const OVERLAY_SCRIPT = `(() => {
  if (window.__ndemo) return;
  const LOGO = ${JSON.stringify(FIAPACT_SVG)};
  const css = [
    '@import url("https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&display=swap");',
    '#__ndemo_sub{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;max-width:960px;width:max-content;pointer-events:none;opacity:0;transition:opacity 180ms ease;font-family:"Outfit",system-ui,sans-serif}',
    '#__ndemo_sub.on{opacity:1}',
    '#__ndemo_sub .pill{display:flex;align-items:center;gap:14px;padding:14px 24px;border-radius:22px;background:rgba(14,14,16,0.92);border:1px solid rgba(255,255,255,0.16);box-shadow:0 18px 44px rgba(0,0,0,0.45);backdrop-filter:blur(14px)}',
    '#__ndemo_sub .tag{flex:none;padding:5px 12px;border-radius:999px;background:rgba(153,69,255,0.22);border:1px solid rgba(153,69,255,0.5);color:#d8b4fe;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase}',
    '#__ndemo_sub .txt{color:#ffffff;font-size:22px;font-weight:600;line-height:1.28;letter-spacing:-0.015em;text-wrap:balance;max-width:740px}',
    '#__ndemo_sub .chip{flex:none;padding:5px 12px;border-radius:999px;background:rgba(20,241,149,0.14);border:1px solid rgba(20,241,149,0.4);color:#14f195;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase}',
    '#__ndemo_sub .chip[data-tone="cyan"]{background:rgba(25,195,214,0.16);border-color:rgba(25,195,214,0.45);color:#67e8f9}',
    '#__ndemo_card{position:fixed;inset:0;z-index:2147483646;display:none;background:#0E0E10;color:#ffffff;font-family:"Outfit",system-ui,sans-serif;padding:56px 76px 120px;flex-direction:column;justify-content:space-between;overflow:hidden}',
    '#__ndemo_card.on{display:flex}',
    '#__ndemo_card::before{content:"";position:absolute;top:-140px;left:-80px;width:460px;height:460px;border-radius:999px;background:radial-gradient(circle,rgba(153,69,255,0.3) 0%,transparent 70%);pointer-events:none}',
    '#__ndemo_card::after{content:"";position:absolute;bottom:-160px;right:-80px;width:460px;height:460px;border-radius:999px;background:radial-gradient(circle,rgba(25,195,214,0.22) 0%,rgba(20,241,149,0.1) 45%,transparent 70%);pointer-events:none}',
    '#__ndemo_card > *{position:relative;z-index:1}',
    '#__ndemo_card .brand{display:flex;align-items:center;gap:16px}',
    '#__ndemo_card .wm{font-size:32px;font-weight:800;letter-spacing:-0.04em}',
    '#__ndemo_card .wm b{color:#9945FF}',
    '#__ndemo_card .kicker{margin-left:auto;padding:7px 16px;border-radius:999px;background:rgba(25,195,214,0.16);border:1px solid rgba(25,195,214,0.4);color:#67e8f9;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase}',
    '#__ndemo_card h1{margin:0;font-size:66px;font-weight:800;line-height:0.98;letter-spacing:-0.045em}',
    '#__ndemo_card h1 em{font-style:normal;color:#14F195}',
    '#__ndemo_card .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:28px}',
    '#__ndemo_card .st{padding:20px 22px;border-radius:22px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12)}',
    '#__ndemo_card .st strong{display:block;font-size:44px;font-weight:800;letter-spacing:-0.04em;color:#ffffff}',
    '#__ndemo_card .st[data-tone="cyan"] strong{color:#19C3D6}',
    '#__ndemo_card .st[data-tone="mint"] strong{color:#14F195}',
    '#__ndemo_card .st[data-tone="purple"] strong{color:#C4B5FD}',
    '#__ndemo_card .st span{display:block;margin-top:6px;font-size:15px;color:#cbd5e1;line-height:1.35}',
    '#__ndemo_card .links{margin-top:26px;display:grid;gap:10px;font-size:19px;color:#cbd5e1}',
    '#__ndemo_card .links b{color:#19C3D6;font-weight:700}',
    '#__ndemo_card .foot{font-size:13px;color:#94a3b8;border-top:1px solid rgba(255,255,255,0.12);padding-top:14px}',
  ].join("");

  function ensure() {
    if (!document.getElementById("__ndemo_css")) {
      const s = document.createElement("style");
      s.id = "__ndemo_css";
      s.textContent = css;
      document.head.appendChild(s);
    }
    let card = document.getElementById("__ndemo_card");
    if (!card) {
      card = document.createElement("div");
      card.id = "__ndemo_card";
      document.body.appendChild(card);
    }
    let sub = document.getElementById("__ndemo_sub");
    if (!sub) {
      sub = document.createElement("div");
      sub.id = "__ndemo_sub";
      sub.innerHTML = '<div class="pill"><span class="tag"></span><span class="txt"></span><span class="chip"></span></div>';
      document.body.appendChild(sub);
    }
    return { card, sub };
  }

  window.__ndemo = {
    subtitle(tag, text, chip, tone) {
      const { sub } = ensure();
      sub.querySelector(".tag").textContent = tag || "";
      sub.querySelector(".txt").textContent = text || "";
      const c = sub.querySelector(".chip");
      c.textContent = chip || "";
      c.setAttribute("data-tone", tone || "mint");
      sub.classList.add("on");
    },
    clearCard() {
      const { card } = ensure();
      card.classList.remove("on");
      card.innerHTML = "";
    },
    showTitle() {
      const { card } = ensure();
      card.innerHTML =
        '<div class="brand">' + LOGO + '<span class="wm">fia<b>pact</b></span><span class="kicker">Solana Devnet · Piloto</span></div>' +
        '<div><h1>El fiado que<br><em>se paga solo</em>.</h1>' +
        '<div class="stats">' +
          '<div class="st" data-tone="cyan"><strong>87,3 %</strong><span>tiene cuenta en Venezuela<br><small>World Bank Findex 2024</small></span></div>' +
          '<div class="st" data-tone="purple"><strong>13,8 %</strong><span>accede a crédito formal<br><small>World Bank Findex 2024</small></span></div>' +
          '<div class="st" data-tone="mint"><strong>41,2 %</strong><span>trabaja por cuenta propia<br><small>ENCOVI 2024</small></span></div>' +
        '</div></div>' +
        '<div class="foot">Solana Devnet · Piloto · personas y comercios ficticios · dólares digitales de prueba · sin dinero real</div>';
      card.classList.add("on");
    },
    showClosing(programId, repoUrl, liveUrl) {
      const { card } = ensure();
      card.innerHTML =
        '<div class="brand">' + LOGO + '<span class="wm">fia<b>pact</b></span><span class="kicker">Código abierto · MIT</span></div>' +
        '<div><h1>El fiado que<br><em>se paga solo</em>.</h1>' +
        '<div class="stats">' +
          '<div class="st" data-tone="cyan"><strong>23</strong><span>instrucciones en Solana Devnet</span></div>' +
          '<div class="st" data-tone="purple"><strong>29</strong><span>eventos auditables en cadena</span></div>' +
          '<div class="st" data-tone="mint"><strong>31 / 31</strong><span>pruebas en verde</span></div>' +
        '</div>' +
        '<div class="links">' +
          '<div>Demo en vivo: <b>' + liveUrl + '</b></div>' +
          '<div>Programa Devnet: <b>' + programId + '</b></div>' +
          '<div>Repositorio: <b>' + repoUrl + '</b></div>' +
        '</div></div>' +
        '<div class="foot">Solana Devnet · Piloto · personas ficticias · dólares digitales de prueba · producción requiere socio licenciado</div>';
      card.classList.add("on");
    },
    scrollToText(needle) {
      const target = needle.toLowerCase();
      for (const el of document.querySelectorAll("h1,h2,h3,section,button,a,strong,label")) {
        if ((el.textContent || "").toLowerCase().includes(target)) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          return true;
        }
      }
      return false;
    },
    clickText(needle, selector) {
      const target = needle.toLowerCase();
      for (const el of document.querySelectorAll(selector || "button,a,[role='tab'],input[type='checkbox']")) {
        const txt = (el.textContent || el.getAttribute("aria-label") || "").toLowerCase();
        if (txt.includes(target)) {
          el.scrollIntoView({ behavior: "instant", block: "center" });
          el.click();
          return true;
        }
      }
      return false;
    },
    checkFirstBox() {
      const box = document.querySelector('input[type="checkbox"]');
      if (box && !box.checked) {
        box.click();
        return true;
      }
      return false;
    },
  };
})();`;

const BEATS = [
  {
    id: "01-que-es-fiapact",
    tag: "¿Qué es Fiapact?",
    chip: "Findex 2024 · ENCOVI",
    tone: "cyan",
    narration:
      "En Venezuela, el ochenta y siete coma tres por ciento tiene cuenta, pero solo el trece coma ocho por ciento accede a crédito formal. Fiapact es infraestructura de crédito productivo sobre Solana: el fiado que se paga solo.",
    async action(page) {
      await page.goto("/");
      await page.eval(`window.__ndemo.showTitle()`);
    },
  },
  {
    id: "02-inicio-inmersivo",
    tag: "01 · Cómo funciona",
    chip: "Solana Devnet · Custodia PDA",
    tone: "cyan",
    narration:
      "En vez de entregar efectivo, financiamos mercancía directo a un proveedor verificado en custodia programable. El comercio confirma que recibió el pedido, vende en bolívares o dólares digitales y su nivel sube solo al cumplir.",
    async action(page, durMs) {
      await page.eval(`window.__ndemo.clearCard()`);
      await page.eval(`window.scrollTo({ top: 0, behavior: "instant" })`);
      await sleep(Math.min(5200, durMs * 0.45));
      await page.eval(`window.__ndemo.scrollToText("Cómo funciona Fiapact")`);
    },
  },
  {
    id: "03-app-login-tarjeta3d",
    tag: "02 · App + Tarjeta 3D",
    chip: "Privy · Solana Devnet",
    tone: "mint",
    narration:
      "Al tocar Abrir App, el usuario entra con Privy o wallet embebida en Solana Devnet sin frases semilla. Al instante ve su tarjeta holográfica con su saldo real, su tope de mercancía y recarga quinientos dólares de prueba en un clic.",
    async action(page, durMs) {
      await page.goto("/app");
      await sleep(900);
      await page.eval(`window.__ndemo.clickText("Entrar a la App", "button")`);
      await sleep(1400);
      await page.eval(`window.__ndemo.clickText("Recargar US$500", "button")`);
      await sleep(Math.min(5800, durMs * 0.52));
    },
  },
  {
    id: "04-pedido-pdf-custodia",
    tag: "03 · Pedido + PDF en cadena",
    chip: "SHA-256 · Tx reales Devnet",
    tone: "cyan",
    narration:
      "En Crédito y Pact, el comercio escribe el producto, cantidad, precio y adjunta la cotización en PDF cuya huella SHA dos cinco seis queda sellada en Solana Devnet. Luego aprobamos el pedido y fondeamos la custodia en tiempo real.",
    async action(page, durMs) {
      await page.eval(`window.__ndemo.clickText("Crédito y Pact", "button")`);
      await sleep(1100);
      await page.eval(`window.__ndemo.scrollToText("Configura tu pedido de mercancía")`);
      await sleep(500);
      await page.eval(`window.__ndemo.clickText("Generar PDF cotización", "button")`);
      await sleep(700);
      await page.eval(`window.__ndemo.clickText("Solicitar pedido", "button")`);
      await sleep(Math.min(5200, durMs * 0.36));
      await page.eval(`window.__ndemo.scrollToText("Aprobar condiciones")`);
      await page.eval(`window.__ndemo.clickText("Aprobar pedido", "button")`);
      await sleep(Math.min(3400, durMs * 0.24));
      await page.eval(`window.__ndemo.clickText("Fondear en custodia", "button")`);
      await sleep(Math.min(3200, durMs * 0.22));
    },
  },
  {
    id: "05-despacho-liberacion",
    tag: "04 · Despacho y liberación",
    chip: "Custodia liberada · Devnet",
    tone: "mint",
    narration:
      "Mientras viaja la mercancía, los fondos siguen protegidos por el contrato. Distribuidora Aurora despacha el pedido y, solo cuando el comercio confirma la entrega, el programa libera el pago al proveedor con firma en Solana Explorer.",
    async action(page, durMs) {
      await page.eval(`window.__ndemo.scrollToText("Despachar mercancía")`);
      await page.eval(`window.__ndemo.clickText("Marcar enviado", "button")`);
      await sleep(Math.min(4500, durMs * 0.4));
      await page.eval(`window.__ndemo.scrollToText("Confirmar entrega y pagar")`);
      await page.eval(`window.__ndemo.clickText("Confirmar entrega", "button")`);
      await sleep(Math.min(4500, durMs * 0.4));
    },
  },
  {
    id: "06-bolivares-venezuela",
    tag: "05 · Flujo en Bolívares",
    chip: "Pago Móvil · Bolívar Connect",
    tone: "cyan",
    narration:
      "Para operar en Venezuela, el cliente paga en bolívares por Pago Móvil vía Coco dentro de Fiapact. Al cierre diario en hora de Caracas se abona el porcentaje pactado y el proveedor puede solicitar su cobro en bolívares vía Bolívar Connect.",
    async action(page, durMs) {
      await page.eval(`window.scrollTo({ top: 0, behavior: "instant" })`);
      await page.eval(`window.__ndemo.clickText("Bolívares (Bs)", "button")`);
      await sleep(Math.min(4200, durMs * 0.38));
      await page.goto("/borrower/checkout?tab=coco");
      await sleep(700);
      await page.eval(`window.__ndemo.scrollToText("Cómo se usan los bolívares")`);
      await sleep(Math.min(4200, durMs * 0.38));
    },
  },
  {
    id: "07-pwa-y-verificacion",
    tag: "06 · App móvil y verificación",
    chip: "Sin jerga · Sin servidor",
    tone: "mint",
    narration:
      "La app móvil del comercio habla español claro sin jerga técnica y con barra flotante. Además, cualquiera puede verificar el nivel real de Carmen y auditar cada evento directo contra Solana Devnet desde su navegador.",
    async action(page, durMs) {
      await page.goto("/borrower");
      await sleep(Math.min(4400, durMs * 0.42));
      await page.goto("/profile#verificar-nivel");
      await sleep(700);
      await page.eval(`window.__ndemo.scrollToText("Verificar nivel")`);
      await sleep(500);
      await page.eval(`window.__ndemo.clickText("Verificar nivel directo en", "button")`);
    },
  },
  {
    id: "08-cierre",
    tag: "Fiapact",
    chip: "Solana Devnet · Open Source",
    tone: "cyan",
    narration:
      "Fiapact: veintitrés instrucciones reales en Solana Devnet, treinta y una pruebas en verde, cotizaciones selladas en cadena, app móvil instalable y código abierto. El fiado que se paga solo.",
    async action(page) {
      await page.eval(
        `window.__ndemo.showClosing(${JSON.stringify(PROGRAM_ID)}, ${JSON.stringify(REPO_URL)}, ${JSON.stringify(LIVE_URL)})`,
      );
    },
  },
];

async function freePort() {
  return new Promise((done, fail) => {
    const s = createServer();
    s.unref();
    s.on("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const slot = this.pending.get(msg.id);
        if (slot) {
          this.pending.delete(msg.id);
          if (msg.error) slot.fail(new Error(msg.error.message));
          else slot.done(msg.result);
        }
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((done, fail) => {
      this.pending.set(id, { done, fail });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function main() {
  const apiKey = loadElevenLabsKey();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY missing in env or apps/web/.env.local");

  const chromeBin = findChrome();
  const workDir = mkdtempSync(join(tmpdir(), "fiapact-narrated-"));
  const audioDir = join(workDir, "audio");
  const framesDir = join(workDir, "frames");
  const profileDir = join(workDir, "chrome-profile");
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(framesDir, { recursive: true });

  // 1. Synthesize all 9 narration clips with ElevenLabs (Rafael's voice)
  log(`voice    ElevenLabs ${VOICE_ID} (${MODEL_ID})`);
  const audioMeta = [];
  let totalNarrationSec = 0;
  for (const beat of BEATS) {
    const mp3Path = join(audioDir, `${beat.id}.mp3`);
    const paddedWav = join(audioDir, `${beat.id}.wav`);
    const { bytes, durationSec } = await synthesizeBeatAudio(apiKey, beat.narration, mp3Path);
    const padSec = 0.45;
    const slotSec = Math.ceil((durationSec + padSec) * 10) / 10;
    // Pad each beat's audio to exact slotSec so video and audio stay sample-accurate
    const pad = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        mp3Path,
        "-af",
        `apad=whole_dur=${slotSec.toFixed(3)}`,
        "-ar",
        "44100",
        "-ac",
        "2",
        "-c:a",
        "pcm_s16le",
        paddedWav,
      ],
      { stdio: "pipe" },
    );
    if (pad.status !== 0) throw new Error(`ffmpeg audio pad failed: ${pad.stderr}`);
    totalNarrationSec += slotSec;
    audioMeta.push({
      id: beat.id,
      mp3Path,
      paddedWav,
      speechSec: durationSec,
      slotSec,
      slotMs: Math.round(slotSec * 1000),
      bytes,
    });
    log(`tts      ${beat.id.padEnd(30)} ${durationSec.toFixed(2)}s -> slot ${slotSec.toFixed(1)}s (${(bytes / 1024).toFixed(0)} KB)`);
  }
  log(`total    ${totalNarrationSec.toFixed(1)}s (${Math.floor(totalNarrationSec / 60)}:${String(Math.round(totalNarrationSec % 60)).padStart(2, "0")})`);

  // Concatenate exact padded audio track
  const concatListPath = join(audioDir, "concat.txt");
  writeFileSync(concatListPath, audioMeta.map((a) => `file '${a.paddedWav}'`).join("\n"));
  const masterWav = join(audioDir, "master.wav");
  const concatRes = spawnSync("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", concatListPath, "-c", "copy", masterWav], {
    stdio: "pipe",
  });
  if (concatRes.status !== 0) throw new Error(`audio concat failed: ${concatRes.stderr}`);

  // 2. Launch headless Chrome & record exact frames synchronized to every beat's audio slot
  const port = await freePort();
  const chrome = spawn(
    chromeBin,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      `--window-size=${VIEW.width},${VIEW.height}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    let wsUrl = "";
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = await res.json();
        const pageTarget = targets.find((t) => t.type === "page");
        if (pageTarget?.webSocketDebuggerUrl) {
          wsUrl = pageTarget.webSocketDebuggerUrl;
          break;
        }
      } catch {}
      await sleep(150);
    }
    if (!wsUrl) throw new Error("Chrome CDP did not start");

    const ws = new WebSocket(wsUrl);
    await new Promise((done, fail) => {
      ws.addEventListener("open", done, { once: true });
      ws.addEventListener("error", fail, { once: true });
    });
    const cdp = new CDP(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEW.width,
      height: VIEW.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try{sessionStorage.setItem("fiapact.intro.seen","1");}catch{}\n${OVERLAY_SCRIPT}`,
    });

    const page = {
      async goto(path) {
        const loaded = new Promise((done) => {
          const handler = () => done();
          cdp.on("Page.loadEventFired", handler);
        });
        await cdp.send("Page.navigate", { url: `${BASE_URL}${path}` });
        await Promise.race([loaded, sleep(4500)]);
        await sleep(350);
        await cdp.send("Runtime.evaluate", { expression: OVERLAY_SCRIPT });
      },
      async eval(expr) {
        await cdp.send("Runtime.evaluate", { expression: expr, awaitPromise: true });
      },
    };

    // Start screencast frame collector
    const capturedFrames = [];
    let frameIndex = 0;
    let recordingStartMs = 0;
    cdp.on("Page.screencastFrame", async (params) => {
      try {
        await cdp.send("Page.screencastFrameAck", { sessionId: params.sessionId });
      } catch {}
      if (!recordingStartMs) return;
      const tSec = (Date.now() - recordingStartMs) / 1000;
      const file = join(framesDir, `f_${String(frameIndex++).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(params.data, "base64"));
      capturedFrames.push({ tSec, file });
    });

    await page.goto("/");
    await page.eval(`window.__ndemo.showTitle()`);
    await sleep(300);

    recordingStartMs = Date.now();
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });

    let timelineCursorMs = 0;
    for (let i = 0; i < BEATS.length; i++) {
      const beat = BEATS[i];
      const meta = audioMeta[i];
      const beatStartReal = Date.now();
      const chunks = buildSubtitleChunks(beat.narration, Math.round(meta.speechSec * 1000));

      // Schedule synced subtitle updates across the exact speech duration
      const subTimers = [];
      for (const ch of chunks) {
        const timer = setTimeout(() => {
          page
            .eval(
              `window.__ndemo.subtitle(${JSON.stringify(beat.tag)}, ${JSON.stringify(ch.text)}, ${JSON.stringify(beat.chip)}, ${JSON.stringify(beat.tone)})`,
            )
            .catch(() => {});
        }, ch.startMs);
        subTimers.push(timer);
      }

      // Immediately show first subtitle chunk & run beat visual choreography
      await page.eval(
        `window.__ndemo.subtitle(${JSON.stringify(beat.tag)}, ${JSON.stringify(chunks[0].text)}, ${JSON.stringify(beat.chip)}, ${JSON.stringify(beat.tone)})`,
      );
      await beat.action(page, meta.slotMs);

      // Hold until exact beat end on master timeline
      timelineCursorMs += meta.slotMs;
      const targetReal = recordingStartMs + timelineCursorMs;
      const waitMs = targetReal - Date.now();
      if (waitMs > 0) await sleep(waitMs);
      for (const t of subTimers) clearTimeout(t);
      log(`beat     ${beat.id.padEnd(30)} ok (${((Date.now() - beatStartReal) / 1000).toFixed(1)}s)`);
    }

    await cdp.send("Page.stopScreencast");
    cdp.close();

    if (capturedFrames.length < 10) throw new Error(`Too few screencast frames: ${capturedFrames.length}`);

    // 3. Resample captured timestamped frames to constant 30fps sequence
    const seqDir = join(workDir, "seq");
    mkdirSync(seqDir, { recursive: true });
    const totalSlots = Math.round(totalNarrationSec * FPS);
    let srcIdx = 0;
    for (let slot = 0; slot < totalSlots; slot++) {
      const t = slot / FPS;
      while (srcIdx + 1 < capturedFrames.length && capturedFrames[srcIdx + 1].tSec <= t) {
        srcIdx++;
      }
      const dst = join(seqDir, `s_${String(slot).padStart(6, "0")}.jpg`);
      try {
        linkSync(capturedFrames[srcIdx].file, dst);
      } catch {
        copyFileSync(capturedFrames[srcIdx].file, dst);
      }
    }

    // 4. Mux constant 30fps H.264 + Rafael's ElevenLabs AAC voiceover
    mkdirSync(dirname(OUT_PATH), { recursive: true });
    const enc = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-framerate",
        String(FPS),
        "-i",
        join(seqDir, "s_%06d.jpg"),
        "-i",
        masterWav,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "21",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-shortest",
        OUT_PATH,
      ],
      { encoding: "utf8" },
    );
    if (enc.status !== 0) throw new Error(`ffmpeg encode failed: ${enc.stderr}`);

    const finalDur = probeDurationSec(OUT_PATH);
    const finalBytes = statSync(OUT_PATH).size;
    log(`\nmp4      ${OUT_PATH}`);
    log(`size     ${(finalBytes / (1024 * 1024)).toFixed(2)} MB`);
    log(`duration ${finalDur.toFixed(2)} s (${Math.floor(finalDur / 60)}:${String(Math.round(finalDur % 60)).padStart(2, "0")})`);
    log(`voice    ElevenLabs ${VOICE_ID} (${MODEL_ID})`);
    log("DONE_NARRATED_VIDEO");
  } finally {
    try {
      chrome.kill("SIGKILL");
    } catch {}
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  warn(err?.stack || String(err));
  process.exit(1);
});
