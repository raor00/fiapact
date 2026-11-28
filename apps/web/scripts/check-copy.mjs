#!/usr/bin/env node
/**
 * Copy gates for spec 004 §5 (no dependencies, runs before Next is installed).
 *
 *   node scripts/check-copy.mjs
 *
 * Three checks, all mandatory:
 *  1. Borrower jargon gate  — apps/web/app/borrower/** must not contain
 *     wallet / billetera / blockchain / transaction / tx / hash / on-chain /
 *     PDA / pubkey, or anything that looks like a base58 account address.
 *  2. Compliance gate       — no forbidden regulatory or "points" vocabulary in
 *     any apps/web source file.
 *  3. Mandatory copy        — the exact phrases required by spec 004 §5.1 must
 *     appear, in the places the spec names.
 *
 * Spec 008 adds the Coco WebView surface to both lexical gates: the same jargon
 * ban applies to app/coco/**, components/coco/** and the rail copy module, the
 * address ban applies too, and the pilot bar plus the mandatory disclosure must
 * be present verbatim.
 *
 * Decision 2026-11-28 (amends spec 004 §6 and spec 009 §2.6) adds a fourth,
 * mandatory check: the honesty labels of the rendered copy under `app/` and
 * `components/` are only `Devnet` (a real devnet transaction or a value decoded
 * from devnet RPC) and `Piloto` (anything that did not come from the chain).
 * "Simulado/simulada/simulador" and "datos de prueba" are retired there; the
 * spec 004 §5.1 disclosure "dólares digitales de prueba" is not a label and
 * stays required. Comments are stripped before that scan, so internal
 * identifiers such as `simulated`, `simulated_processing` or
 * `SimulatedCocoRailAdapter` stay as they are.
 *
 * Exit code 0 means every gate passed. Any hit prints file:line and exits 1.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SCAN_ROOT = join(ROOT, "app");
const COMPONENTS_ROOT = join(ROOT, "components");
const LIB_ROOT = join(ROOT, "lib");
const SKIP_DIRS = new Set(["node_modules", ".next", ".turbo"]);
const SCAN_EXTENSIONS = [".ts", ".tsx", ".css", ".md"];

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, out);
    } else if (SCAN_EXTENSIONS.some((extension) => entry.name.endsWith(extension))) {
      out.push(full);
    }
  }
  return out;
}

const files = [...walk(SCAN_ROOT), ...walk(COMPONENTS_ROOT), ...walk(LIB_ROOT)];

/**
 * Borrower-facing trees. `components/dynamic/**` renders the borrower variant of
 * every spec 009 element (toasts, dock, dialogs, stepper), so the same jargon and
 * address bans apply there (spec 009 §2 rule 3).
 */
const BORROWER_PREFIXES = [join("app", "borrower") + sep, join("components", "dynamic") + sep];

/**
 * Coco WebView surface (spec 008 §8.1, §11 layer 4): the borrower jargon ban and
 * the address ban apply to the same routes and to the rail copy module, which
 * renders text a shopkeeper reads.
 */
const COCO_PREFIXES = [join("app", "coco") + sep, join("components", "coco") + sep];
const COCO_EXTRA_FILES = [join("lib", "rails", "coco", "copy.ts")];
const COCO_SHELL_COPY_FILE = join("components", "coco", "copy.ts");

/**
 * Borrower-facing surfaces that live outside app/borrower/**. The copy module and
 * the shared action button both render text a borrower reads, so the jargon gate
 * has to cover them too (spec 006 M3).
 */
const BORROWER_EXTRA_FILES = [
  join("lib", "borrower-copy.ts"),
  join("components", "action-button.tsx"),
  join("lib", "dynamic", "copy-borrower.ts"),
];

const BORROWER_JARGON = [
  /\bwallet\b/i,
  /\bbilletera\b/i,
  /\bblockchain\b/i,
  /cadena de bloques/i,
  /\btransaction\b/i,
  /\btransacci[oó]n\b/i,
  /\btx\b/i,
  /\bhash\b/i,
  /on-chain/i,
  /\bpda\b/i,
  /\bpubkey\b/i,
];

const COMPLIANCE_WORDS = [
  /\bbanco\b/i,
  /\bfinanciera\b/i,
  /\brendimiento\b/i,
  /\brentabilidad\b/i,
  /inter[eé]s garantizado/i,
  /\bgarantizado\b/i,
  /sin riesgo/i,
  /\binversionistas?\b/i,
  /\binversi[oó]n\b/i,
  /pr[eé]stamo personal/i,
  /cr[eé]dito de consumo/i,
  /\busdt\b/i,
  /\byield\b/i,
  /\binvestors?\b/i,
  /\bbank\b/i,
  /we hold your money/i,
  /\bguaranteed\b/i,
  /\bcustodian\b/i,
  /\bcustodio\b/i,
  /puntos de reputaci[oó]n/i,
  /reputation points/i,
  /\bcashback\b/i,
  /recompensa en tokens/i,
];

const BASE58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/;

// The exact phrases live as literals in lib/borrower-copy.ts (one line each) so
// a plain grep can prove them; the screens render those constants. The two
// footer disclosures keep their own literal because each shell owns its copy.
const REQUIRED = [
  {
    phrase: "custodia del programa hasta que confirmes",
    files: [join("lib", "borrower-copy.ts")],
  },
  {
    phrase: "catálogo de proveedores verificados",
    files: [join("lib", "borrower-copy.ts")],
  },
  {
    phrase: "reposición automática dentro de tus topes",
    files: [join("lib", "borrower-copy.ts")],
  },
  {
    phrase: "Confirma solo si revisaste la mercancía.",
    files: [join("lib", "borrower-copy.ts")],
  },
  {
    phrase: "dólares digitales de prueba",
    files: [
      join("lib", "borrower-copy.ts"),
      join("app", "borrower", "layout.tsx"),
      join("components", "site-shell.tsx"),
    ],
  },
];

const failures = [];

for (const file of files) {
  const rel = relative(ROOT, file);
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n");
  const isBorrower =
    BORROWER_PREFIXES.some((prefix) => rel.startsWith(prefix)) ||
    BORROWER_EXTRA_FILES.includes(rel);
  const isCoco =
    COCO_PREFIXES.some((prefix) => rel.startsWith(prefix)) || COCO_EXTRA_FILES.includes(rel);

  lines.forEach((line, index) => {
    for (const pattern of COMPLIANCE_WORDS) {
      if (pattern.test(line)) {
        failures.push(`[compliance] ${rel}:${index + 1}: ${pattern} → ${line.trim()}`);
      }
    }
    if (!isBorrower && !isCoco) return;
    const gate = isBorrower ? "borrower-jargon" : "coco-jargon";
    const addressGate = isBorrower ? "borrower-address" : "coco-address";
    for (const pattern of BORROWER_JARGON) {
      if (pattern.test(line)) {
        failures.push(`[${gate}] ${rel}:${index + 1}: ${pattern} → ${line.trim()}`);
      }
    }
    if (BASE58.test(line)) {
      failures.push(`[${addressGate}] ${rel}:${index + 1}: base58-looking token → ${line.trim()}`);
    }
  });
}

for (const requirement of REQUIRED) {
  for (const target of requirement.files) {
    const full = join(ROOT, target);
    // Normalize whitespace: JSX line breaks must not hide a phrase, and must
    // not let a reflowed sentence pass as the same sentence either.
    const source = readFileSync(full, "utf8").replace(/\s+/g, " ");
    if (!source.includes(requirement.phrase)) {
      failures.push(
        `[required-copy] ${target}: missing verbatim phrase "${requirement.phrase}"`,
      );
    }
  }
}

/**
 * Spec 008 §7 approved copy (Amendment 1). The rail strings live once in the rail copy
 * module and the shell strings once in the shell copy module, so a plain grep
 * proves them and no screen can quietly reword a disclosure.
 */
const REQUIRED_COCO = [
  {
    file: join("lib", "rails", "coco", "copy.ts"),
    phrases: [
      "MODO PILOTO · PAGO MÓVIL",
      "Los montos de esta pantalla son dólares digitales de prueba. No es dinero real.",
      "Personas y negocios ficticios del piloto.",
      "Estás viendo la vista previa fuera de Coco.",
      "Piloto · En proceso (no se movieron bolívares reales)",
      "Piloto · Conciliado en el piloto (no se movieron bolívares reales)",
      "En proceso en Coco · Pendiente de confirmación final",
      "Solicitud recibida por Coco. Falta confirmar la acreditación final en bolívares",
      "Marcar como conciliado en el piloto",
      "Monto referencial en bolívares (solo demostración, no vinculante).",
      "Pasar liquidación a bolívares por Pago Móvil (piloto)",
      "La liquidación al proveedor todavía no está verificada en este piloto",
      "Cobrar con Pago Móvil vía Coco (piloto)",
      "Pago Móvil vía Coco · modo piloto",
      "Este flujo vive dentro de Fiapact.",
      "Cerrar el día desde Coco (piloto)",
      "Código de entidad (4 dígitos)",
    ],
  },
  {
    file: COCO_SHELL_COPY_FILE,
    phrases: [
      "ENTORNO INTERNO DE INTEGRACIÓN · NO ES UN PRODUCTO · MODO PILOTO",
      "El producto es Fiapact. Coco es el medio de pago, no una pantalla aparte.",
      "SOLO PANTALLA · HOJA DE RUTA — REQUIERE REVISIÓN LEGAL",
    ],
  },
];

for (const requirement of REQUIRED_COCO) {
  const source = readFileSync(join(ROOT, requirement.file), "utf8").replace(/\s+/g, " ");
  for (const phrase of requirement.phrases) {
    if (!source.includes(phrase)) {
      failures.push(`[required-copy] ${requirement.file}: missing Coco phrase "${phrase}"`);
    }
  }
}

/**
 * The labels themselves must live in one module and the bars must render it, so
 * the retired wording cannot come back through a screen that retypes it.
 */
const REQUIRED_LABELS = [
  { file: join("lib", "honesty-labels.ts"), token: 'export const PILOT = "Piloto"' },
  { file: join("lib", "honesty-labels.ts"), token: 'export const PILOT_MODE = "Modo piloto"' },
  { file: join("lib", "honesty-labels.ts"), token: 'export const DEVNET = "Devnet"' },
  { file: join("lib", "honesty-labels.ts"), token: 'export const LOCALNET = "Localnet"' },
  // The caption has to know which cluster was read and which surface renders it,
  // or a live localnet session would be labelled devnet.
  { file: join("lib", "honesty-labels.ts"), token: 'export type SurfaceTone = "ops" | "borrower"' },
  { file: join("components", "site-shell.tsx"), token: "clusterChip(" },
  { file: join("app", "borrower", "layout.tsx"), token: "clusterChip(" },
  { file: join("app", "audit", "audit-explorer.tsx"), token: "dataSourceLabel(" },
  { file: join("components", "dynamic", "toast-host.tsx"), token: "dataSourceLabel(" },
  { file: join("components", "dynamic", "money-trail-dock.tsx"), token: "dataSourceLabel(" },
];

for (const requirement of REQUIRED_LABELS) {
  const source = readFileSync(join(ROOT, requirement.file), "utf8");
  if (!source.includes(requirement.token)) {
    failures.push(`[required-label] ${requirement.file}: missing "${requirement.token}"`);
  }
}

/**
 * Retired honesty labels (decision 2026-11-28). The rendered copy of `app/` and
 * `components/` says `Devnet` for a real devnet transaction or a devnet RPC read
 * and `Piloto` for everything else. Comments are blanked first: internal
 * identifiers (`simulated`, `simulated_processing`, `SimulatedCocoRailAdapter`,
 * `styles.simulatedTag`) and explanatory comments stay as they are, and so does
 * the spec 004 §5.1 disclosure "dólares digitales de prueba", which is not a
 * label. Strings a screen renders from `lib/` are covered by the required
 * phrases above and by the Coco rail list.
 */
const RENDERED_LABEL_BAN = [
  {
    pattern: /simulad/i,
    hint: "retired label: say Piloto, or Devnet when the value came from the chain",
  },
  {
    pattern: /dato[s]?\s+de\s+prueba/i,
    hint: 'retired label: say "datos del piloto"',
  },
];

const RENDERED_ROOTS = [join("app") + sep, join("components") + sep];

/** Blank `//` and block comments while keeping every line and column. */
function blankComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(
      /(^|[^:])\/\/[^\n]*/g,
      (match, prefix) => prefix + " ".repeat(match.length - prefix.length),
    );
}

for (const file of files) {
  const rel = relative(ROOT, file);
  if (!RENDERED_ROOTS.some((prefix) => rel.startsWith(prefix))) continue;
  const source = blankComments(readFileSync(file, "utf8"));
  source.split("\n").forEach((line, index) => {
    for (const rule of RENDERED_LABEL_BAN) {
      if (rule.pattern.test(line)) {
        failures.push(`[honesty-label] ${rel}:${index + 1}: ${rule.hint} → ${line.trim()}`);
      }
    }
  });
}

/**
 * The exact phrases must also be *rendered*: asserting only the constants would
 * pass while a screen quietly retyped the sentence. Each entry names the code
 * that has to reference the constant (spec 006 M3).
 */
const REQUIRED_REFERENCES = [
  { file: join("app", "borrower", "catalog", "catalog-browser.tsx"), token: "proposalText(" },
  { file: join("app", "borrower", "catalog", "page.tsx"), token: "CATALOG_SUBTITLE" },
  { file: join("app", "funder", "page.tsx"), token: "CATALOG_SUBTITLE" },
  { file: join("app", "borrower", "restock", "page.tsx"), token: "RESTOCK_SUBTITLE" },
  { file: join("app", "borrower", "pact", "pact-panel.tsx"), token: "CONFIRM_GUARDRAIL" },
  { file: join("app", "supplier", "page.tsx"), token: "CUSTODY" },
  { file: join("app", "borrower", "layout.tsx"), token: "dólares digitales de prueba" },
  { file: join("components", "site-shell.tsx"), token: "dólares digitales de prueba" },
];

/**
 * The harness must also *render* the approved copy: the harness banner, the pilot
 * bar and the disclosure stay in the layout, the in-app-only note stays on every
 * case that could be screenshotted, and each route keeps the action it owns.
 *
 * `NO_BRIDGE_NOTICE` stays required verbatim in the rail copy module, but the
 * shell no longer renders it: product constraint 2026-11-28 removed every "go to
 * the other app" sentence from user-facing text.
 */
const REQUIRED_COCO_REFERENCES = [
  { file: join("app", "coco", "layout.tsx"), token: "HarnessBanner" },
  { file: join("app", "coco", "layout.tsx"), token: "CocoPilotBar" },
  { file: join("app", "coco", "layout.tsx"), token: "CocoDisclaimer" },
  { file: join("components", "coco", "chrome.tsx"), token: "PILOT_BADGE" },
  { file: join("components", "coco", "chrome.tsx"), token: "PILOT_FOOTER_DISCLOSURE" },
  { file: join("components", "coco", "bridge-notice.tsx"), token: "PRODUCT_IS_FIAPACT" },
  { file: join("app", "coco", "page.tsx"), token: "BridgeNotice" },
  { file: join("app", "coco", "supplier-payout", "page.tsx"), token: "SUPPLIER_PAYOUT_UNVERIFIED" },
  { file: join("app", "coco", "supplier-payout", "page.tsx"), token: "SUPPLIER_PAYOUT_BLOCKED" },
  { file: join("app", "coco", "daily-close", "page.tsx"), token: "DAILY_CLOSE_CTA" },
  { file: join("app", "coco", "checkout", "page.tsx"), token: "CUSTOMER_CHECKOUT_CTA" },
  { file: join("app", "coco", "checkout", "page.tsx"), token: "CocoRailPanel" },
  // Spec 008 §4.1 / WU-C6: the primary rail is embedded in the real borrower
  // checkout, not reached through a redirect.
  { file: join("app", "borrower", "checkout", "checkout-panel.tsx"), token: "CocoCheckoutEmbed" },
  { file: join("components", "coco", "checkout-embed.tsx"), token: "CUSTOMER_CHECKOUT_PILL" },
  { file: join("components", "coco", "checkout-embed.tsx"), token: "IN_APP_ONLY_NOTE" },
  { file: join("app", "coco", "daily-close", "page.tsx"), token: "CocoRailPanel" },
  { file: join("components", "coco", "simulated-action.tsx"), token: "SimulationBadge" },
];

for (const requirement of [...REQUIRED_REFERENCES, ...REQUIRED_COCO_REFERENCES]) {
  const source = readFileSync(join(ROOT, requirement.file), "utf8");
  if (!source.includes(requirement.token)) {
    failures.push(
      `[required-copy] ${requirement.file}: does not render "${requirement.token}"`,
    );
  }
}

if (failures.length > 0) {
  console.error(`copy gates FAILED (${failures.length}):\n`);
  for (const failure of failures) console.error(`  ${failure}`);
  console.error("\nSee specs/004-demo-experience.md §5.2 and §5.1, plus the honesty-label decision of 2026-11-28.");
  process.exit(1);
}

console.log(
  `copy gates OK: ${files.length} files scanned; borrower jargon 0; compliance 0; honesty labels only Devnet/Piloto; required phrases present.`,
);
