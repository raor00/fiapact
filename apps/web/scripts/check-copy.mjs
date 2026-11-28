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

const BORROWER_PREFIX = join("app", "borrower") + sep;

/**
 * Borrower-facing surfaces that live outside app/borrower/**. The copy module and
 * the shared action button both render text a borrower reads, so the jargon gate
 * has to cover them too (spec 006 M3).
 */
const BORROWER_EXTRA_FILES = [join("lib", "borrower-copy.ts"), join("components", "action-button.tsx")];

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
  const isBorrower = rel.startsWith(BORROWER_PREFIX) || BORROWER_EXTRA_FILES.includes(rel);

  lines.forEach((line, index) => {
    for (const pattern of COMPLIANCE_WORDS) {
      if (pattern.test(line)) {
        failures.push(`[compliance] ${rel}:${index + 1}: ${pattern} → ${line.trim()}`);
      }
    }
    if (!isBorrower) return;
    for (const pattern of BORROWER_JARGON) {
      if (pattern.test(line)) {
        failures.push(`[borrower-jargon] ${rel}:${index + 1}: ${pattern} → ${line.trim()}`);
      }
    }
    if (BASE58.test(line)) {
      failures.push(`[borrower-address] ${rel}:${index + 1}: base58-looking token → ${line.trim()}`);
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

for (const requirement of REQUIRED_REFERENCES) {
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
  console.error("\nSee specs/004-demo-experience.md §5.2 and §5.1.");
  process.exit(1);
}

console.log(
  `copy gates OK: ${files.length} files scanned; borrower jargon 0; compliance 0; required phrases present.`,
);
