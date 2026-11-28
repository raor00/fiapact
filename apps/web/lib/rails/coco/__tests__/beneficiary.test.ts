import assert from "node:assert/strict";
import test from "node:test";

import {
  assertNoRawBeneficiaryPii,
  beneficiaryHashHex,
  canonicalizeDocument,
  canonicalizeInstitutionCode,
  canonicalizePhone,
  containsRawBeneficiaryPii,
  maskBeneficiary,
  maskDocument,
  maskPhone,
  PILOT_FIXTURE_BENEFICIARY,
  scrubBeneficiaryPii,
  validateBeneficiary,
  type BeneficiaryInput,
} from "../beneficiary";

const SALT = "unit-test-salt";
const FIXTURE: BeneficiaryInput = {
  phone: "0412-123-4567",
  document: "J-12345678-9",
  institutionCode: "0102",
};

test("every mobile prefix in service is accepted and canonicalized", () => {
  for (const prefix of ["0412", "0414", "0416", "0424", "0426"]) {
    assert.equal(canonicalizePhone(`${prefix}1234567`), `${prefix}1234567`);
    assert.equal(canonicalizePhone(`${prefix}-123-45-67`), `${prefix}1234567`);
    assert.equal(canonicalizePhone(`+58 ${prefix.slice(1)} 1234567`), `${prefix}1234567`);
    assert.equal(canonicalizePhone(`58${prefix.slice(1)}1234567`), `${prefix}1234567`);
  }
});

test("prefixes that do not exist are refused", () => {
  for (const value of ["04001234567", "04111234567", "0413", "0412123456", "041212345678", "", "abc"]) {
    assert.equal(canonicalizePhone(value), null, `"${value}" must be refused`);
  }
});

test("documents: a person is V/E plus 6-8 digits, a company J/G plus 8 and a check", () => {
  assert.equal(canonicalizeDocument("V-12.345.678"), "V-12345678");
  assert.equal(canonicalizeDocument("v12345678"), "V-12345678");
  assert.equal(canonicalizeDocument("J-12345678-9"), "J-12345678-9");
  assert.equal(canonicalizeDocument("E 123 456 "), "E-123456");
  assert.equal(canonicalizeDocument("G-12345678-9"), "G-12345678-9");
  assert.equal(canonicalizeDocument("J-12345678"), "J-12345678");

  for (const value of ["X-12345678", "12345678", "V-12345", "V-1234567890", "V-12345678-9", "J-1234567"]) {
    assert.equal(canonicalizeDocument(value), null, `"${value}" must be refused`);
  }
});

test("the receiving-entity code is exactly four digits", () => {
  assert.equal(canonicalizeInstitutionCode("0102"), "0102");
  assert.equal(canonicalizeInstitutionCode(" 0102 "), "0102");
  for (const value of ["102", "01020", "01a2", "", "0102-5"]) {
    assert.equal(canonicalizeInstitutionCode(value), null, `"${value}" must be refused`);
  }
});

test("validation names the bad field and never echoes the value", () => {
  const badPhone = validateBeneficiary({ ...FIXTURE, phone: "0400-999-9999" });
  assert.equal(badPhone.ok, false);
  assert.deepEqual(
    { ...badPhone },
    { ok: false, errorCode: "INVALID_BENEFICIARY", field: "phone" },
  );
  assert.equal(JSON.stringify(badPhone).includes("0400"), false);

  const badDocument = validateBeneficiary({ ...FIXTURE, document: "Z-1" });
  assert.equal(badDocument.ok, false);
  assert.equal(badDocument.ok === false ? badDocument.field : "", "document");

  const badInstitution = validateBeneficiary({ ...FIXTURE, institutionCode: "12" });
  assert.equal(badInstitution.ok, false);
  assert.equal(badInstitution.ok === false ? badInstitution.field : "", "institutionCode");

  const good = validateBeneficiary(FIXTURE);
  assert.equal(good.ok, true);
  assert.deepEqual(good.ok ? good.value : null, {
    phone: "04121234567",
    document: "J-12345678-9",
    institutionCode: "0102",
  });
});

test("masking keeps the shape a person recognizes and nothing else", () => {
  assert.equal(maskPhone("04121234567"), "0412-***-4567");
  assert.equal(maskDocument("J-12345678-9"), "J-0000****-9");
  assert.equal(maskDocument("V-12345678"), "V-0000****");
});

test("the persisted beneficiary carries no raw phone, cedula or RIF", () => {
  const masked = maskBeneficiary(FIXTURE, SALT);
  const persisted = JSON.stringify(masked);

  assert.equal(persisted.includes("04121234567"), false);
  assert.equal(persisted.includes("1234567"), false);
  assert.equal(persisted.includes("12345678"), false);
  assert.equal(persisted.includes("0412-123-4567"), false);
  assert.match(masked.phoneMasked, /^0412-\*\*\*-\d{4}$/);
  assert.match(masked.documentMasked, /^J-0000\*\*\*\*-\d$/);
  assert.match(masked.beneficiaryHashHex, /^[0-9a-f]{64}$/);
  assert.equal(masked.institutionCode, "0102");
  assert.equal(containsRawBeneficiaryPii(persisted), false);
});

test("the hash is salted, deterministic and not the raw identifier", () => {
  const canonical = { phone: "04121234567", document: "J-12345678-9", institutionCode: "0102" };
  const first = beneficiaryHashHex(canonical, SALT);

  assert.equal(beneficiaryHashHex(canonical, SALT), first);
  assert.notEqual(beneficiaryHashHex(canonical, `${SALT}-other`), first);
  assert.notEqual(beneficiaryHashHex({ ...canonical, phone: "04141234567" }, SALT), first);
  assert.equal(first.includes("0412"), false);
  assert.match(first, /^[0-9a-f]{64}$/);
});

test("hashing without a salt is refused instead of silently unsalted", () => {
  const canonical = { phone: "04121234567", document: "J-12345678-9", institutionCode: "0102" };
  assert.throws(() => beneficiaryHashHex(canonical, ""), /salt is required/);
  assert.throws(() => beneficiaryHashHex(canonical, "   "), /salt is required/);
  assert.throws(() => maskBeneficiary(FIXTURE, ""), /salt is required/);
});

test("invalid input throws instead of producing a half-masked record", () => {
  assert.throws(() => maskBeneficiary({ ...FIXTURE, phone: "nope" }, SALT), /phone is invalid/);
  assert.throws(() => maskBeneficiary({ ...FIXTURE, document: "Z" }, SALT), /document is invalid/);
  assert.throws(() => maskBeneficiary({ ...FIXTURE, institutionCode: "1" }, SALT), /institutionCode/);
});

test("the PII scrubber catches raw destinations and leaves masked text alone", () => {
  assert.equal(containsRawBeneficiaryPii("transferir a 0412-123-4567"), true);
  assert.equal(containsRawBeneficiaryPii("transferir a 04121234567"), true);
  assert.equal(containsRawBeneficiaryPii("+58 412 1234567"), true);
  assert.equal(containsRawBeneficiaryPii("RIF J-12345678-9"), true);
  assert.equal(containsRawBeneficiaryPii("V12345678"), true);

  assert.equal(containsRawBeneficiaryPii("0412-***-4567"), false);
  assert.equal(containsRawBeneficiaryPii("Fiapact · Liquidación pedido FP-PO1042-1"), false);
  assert.equal(containsRawBeneficiaryPii(""), false);

  assert.equal(scrubBeneficiaryPii("pagar a 0412-123-4567 hoy"), "pagar a [redacted] hoy");
  assert.equal(
    scrubBeneficiaryPii("0412-123-4567 y 0424-765-4321"),
    "[redacted] y [redacted]",
    "every occurrence must be scrubbed, not just the first",
  );
  assert.throws(
    () => assertNoRawBeneficiaryPii("0412-123-4567", "test note"),
    /raw Pago Movil identifier/,
  );
  assert.doesNotThrow(() => assertNoRawBeneficiaryPii("0412-***-4567", "test note"));
});

test("the pilot fixture is obviously fictional and still valid", () => {
  assert.match(PILOT_FIXTURE_BENEFICIARY.phone, /^0412-000-0000$/);
  assert.equal(validateBeneficiary(PILOT_FIXTURE_BENEFICIARY).ok, true);
  const masked = maskBeneficiary(PILOT_FIXTURE_BENEFICIARY, SALT);
  assert.equal(masked.phoneMasked, "0412-***-0000");
  assert.equal(masked.documentMasked, "J-0000****-0");
});
