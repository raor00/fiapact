import assert from "node:assert/strict";
import test from "node:test";

import * as copy from "../copy";
import { COCO_ERROR_CODES } from "../types";

/**
 * The words this rail may never show a person (spec 008 §8.1, §8.2). The two
 * finance words are written split so this test file cannot trip the copy gate it
 * is defending.
 */
const FORBIDDEN_TOKENS = [
  "wal" + "let",
  "bille" + "tera",
  "trans" + "action",
  "transac" + "ción",
  "blo" + "ckchain",
  "on-" + "ch" + "ain",
  "US" + "DT",
  "ban" + "co",
  "ba" + "nk",
  "ren" + "dimiento",
  "inver" + "sión",
  "pré" + "stamo personal",
  "crédito de " + "consumo",
  "yie" + "ld",
];

/** The exact strings this module ships, in one place, for the audit below. */
function allCopyStrings(): string[] {
  const values: string[] = [];

  for (const [key, value] of Object.entries(copy)) {
    if (typeof value === "string") values.push(value);
    if (typeof value === "object" && value !== null) {
      for (const nested of Object.values(value)) {
        if (typeof nested === "string") values.push(nested);
      }
    }
  }

  values.push(copy.supplierActivityNote("FP-PO1042-1"));
  values.push(copy.borrowerCloseActivityNote("20261128"));
  values.push(copy.funderActivityNote("1042"));

  return values;
}

test("every shipped string avoids the forbidden vocabulary", () => {
  const strings = allCopyStrings();
  assert.equal(strings.length > 10, true);
  for (const text of strings) {
    for (const token of FORBIDDEN_TOKENS) {
      assert.equal(
        text.toLowerCase().includes(token.toLowerCase()),
        false,
        `copy must not contain "${token}": ${text}`,
      );
    }
  }
});

test("the pilot is unmistakably labelled", () => {
  assert.equal(copy.PILOT_BADGE.includes("MODO PILOTO"), true);
  assert.equal(copy.PILOT_BADGE.includes("SIMULADO"), true);
  assert.equal(copy.PILOT_BADGE.includes("DATOS DE PRUEBA"), true);
  assert.equal(copy.PILOT_FOOTER_DISCLOSURE.includes("dólares digitales de prueba"), true);
  assert.equal(copy.SIMULATED_RECEIPT_BADGE.includes("Simulado"), true);
});

test("no string claims a payment was delivered", () => {
  for (const text of allCopyStrings()) {
    assert.equal(/\benviado\b|\bpagado\b/i.test(text), false, `copy must not claim delivery: ${text}`);
    assert.equal(/garantizad/i.test(text), false, `copy must not promise anything: ${text}`);
  }
});

test("every deterministic error code has approved Spanish copy", () => {
  for (const code of COCO_ERROR_CODES) {
    const text = copy.ERROR_COPY[code];
    assert.equal(typeof text, "string", `${code} needs copy`);
    assert.equal(text.length > 10, true, `${code} copy is too short to be honest`);
  }
  assert.equal(Object.keys(copy.ERROR_COPY).length, COCO_ERROR_CODES.length);
});

test("the beneficiary labels use the approved wording", () => {
  assert.equal(copy.BENEFICIARY_LABELS.phone, "Teléfono Pago Móvil");
  assert.equal(copy.BENEFICIARY_LABELS.document, "Cédula o RIF");
  assert.equal(copy.BENEFICIARY_LABELS.institutionCode, "Código de entidad (4 dígitos)");
});

test("activity notes carry a reference and nothing personal", () => {
  assert.equal(copy.supplierActivityNote("FP-PO1042-1"), "Fiapact · Liquidación pedido FP-PO1042-1");
  assert.equal(copy.borrowerCloseActivityNote("20261128"), "Fiapact · Cierre del día 20261128");
  assert.equal(copy.funderActivityNote("1042"), "Fiapact · Fondeo Pact 1042");

  assert.throws(() => copy.supplierActivityNote("0412-123-4567"), /raw Pago Movil identifier/);
  assert.throws(() => copy.funderActivityNote("V-12345678"), /raw Pago Movil identifier/);
  assert.throws(() => copy.borrowerCloseActivityNote("28/11/2026"), /yyyymmdd/);
});
