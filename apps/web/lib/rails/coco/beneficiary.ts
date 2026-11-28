/**
 * Venezuelan Pago Movil destination handling (spec 008 §9).
 *
 * Three jobs, in this order:
 *  1. validate the three fields a Pago Movil transfer needs;
 *  2. canonicalize them so the same destination always produces the same hash;
 *  3. mask them, so the only representation that leaves this module is masked
 *     plus a salted hash.
 *
 * Every raw number, cedula and RIF is high-sensitivity personal data. It never
 * reaches Solana, a URL, a log line, a storage key or an activity note
 * (docs/data-model.md §1, §3; `AGENTS.md` Rule 5).
 */

import { sha256Hex } from "./hash";
import type { MaskedBeneficiary } from "./types";

/** Mobile prefixes in service in Venezuela. Confirm the authoritative set post-GO. */
export const VENEZUELAN_MOBILE_PREFIXES = ["0412", "0414", "0416", "0424", "0426"] as const;

/** Document letters: V and E for a person, J for a company, G for a public body. */
export const DOCUMENT_LETTERS = ["V", "E", "J", "G"] as const;

export type BeneficiaryInput = {
  /** As typed by the person: "0412-123-4567", "04121234567" or "+58 412 1234567". */
  phone: string;
  /** As typed by the person: "V-12.345.678", "J-12345678-9". */
  document: string;
  /** Four-digit receiving-entity routing code, e.g. "0102". */
  institutionCode: string;
};

export type CanonicalBeneficiary = {
  phone: string;
  document: string;
  institutionCode: string;
};

export type BeneficiaryFailure = {
  ok: false;
  errorCode: "INVALID_BENEFICIARY";
  /** Which field is wrong. Deliberately does not echo the value. */
  field: "phone" | "document" | "institutionCode";
};

export type BeneficiaryValidation =
  | { ok: true; value: CanonicalBeneficiary }
  | BeneficiaryFailure;

/** Fictional pilot destination: obvious dummy data, never a real person. */
export const PILOT_FIXTURE_BENEFICIARY: BeneficiaryInput = {
  phone: "0412-000-0000",
  document: "J-00000000-0",
  institutionCode: "0102",
};

/**
 * Canonical phone: eleven national digits, `04` + prefix + seven digits.
 * Accepts the E.164 form by dropping the `+58` country code, because that is
 * what a Venezuelan number looks like when it comes back from a contact list.
 */
export function canonicalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-.()]/g, "");
  const national = digits.startsWith("+58")
    ? `0${digits.slice(3)}`
    : digits.startsWith("58") && digits.length === 12
      ? `0${digits.slice(2)}`
      : digits;
  if (!/^04\d{9}$/.test(national)) return null;
  const prefix = national.slice(0, 4);
  if (!(VENEZUELAN_MOBILE_PREFIXES as readonly string[]).includes(prefix)) return null;
  return national;
}

/**
 * Canonical document: uppercase letter, dash, the identifying digits, and for a
 * company or public body the optional check digit as its own group
 * (`J-12345678-9`). A person's cedula is 6-8 digits; a company's RIF is 8 digits
 * plus check digit. Anything longer is not a document we can validate.
 */
export function canonicalizeDocument(raw: string): string | null {
  const compact = raw.replace(/[\s.]/g, "").toUpperCase();

  const person = /^([VE])-?(\d{6,8})$/.exec(compact);
  if (person) return `${person[1]}-${person[2]}`;

  const company = /^([JG])-?(\d{8})(?:-?(\d))?$/.exec(compact);
  if (company) {
    const check = company[3];
    return check ? `${company[1]}-${company[2]}-${check}` : `${company[1]}-${company[2]}`;
  }

  return null;
}

export function canonicalizeInstitutionCode(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, "");
  return /^\d{4}$/.test(digits) ? digits : null;
}

export function validateBeneficiary(input: BeneficiaryInput): BeneficiaryValidation {
  const phone = canonicalizePhone(input.phone);
  if (!phone) return { ok: false, errorCode: "INVALID_BENEFICIARY", field: "phone" };

  const document = canonicalizeDocument(input.document);
  if (!document) return { ok: false, errorCode: "INVALID_BENEFICIARY", field: "document" };

  const institutionCode = canonicalizeInstitutionCode(input.institutionCode);
  if (!institutionCode) return { ok: false, errorCode: "INVALID_BENEFICIARY", field: "institutionCode" };

  return { ok: true, value: { phone, document, institutionCode } };
}

/** "04121234567" -> "0412-***-0000": prefix plus the last four digits. */
export function maskPhone(canonicalPhone: string): string {
  const prefix = canonicalPhone.slice(0, 4);
  const lastFour = canonicalPhone.slice(-4);
  return `${prefix}-***-${lastFour}`;
}

/**
 * "J-12345678-9" -> "J-0000****-9". The check digit stays because it is printed
 * on every receipt and reveals nothing; the identifying digits do not.
 */
export function maskDocument(canonicalDocument: string): string {
  const [letter, body, check] = canonicalDocument.split("-");
  const masked = letter === undefined || body === undefined ? "****" : `${letter}-0000****`;
  return check ? `${masked}-${check}` : masked;
}

/**
 * Salted hash of the canonical destination. The salt is required: an unsalted
 * hash of an eleven-digit number is a lookup away from being the number itself.
 */
export function beneficiaryHashHex(canonical: CanonicalBeneficiary, salt: string): string {
  const trimmedSalt = (salt ?? "").trim();
  if (!trimmedSalt) {
    throw new Error("a beneficiary hash salt is required; refusing to hash an identifier unsalted");
  }
  const tuple = `${canonical.phone}|${canonical.document}|${canonical.institutionCode}`;
  return sha256Hex(`${trimmedSalt}:${tuple}`);
}

/** The only persisted shape. Throws on an invalid input instead of masking it. */
export function maskBeneficiary(input: BeneficiaryInput, salt: string): MaskedBeneficiary {
  const validation = validateBeneficiary(input);
  if (!validation.ok) {
    throw new Error(`beneficiary ${validation.field} is invalid`);
  }
  const canonical = validation.value;
  return {
    phoneMasked: maskPhone(canonical.phone),
    documentMasked: maskDocument(canonical.document),
    institutionCode: canonical.institutionCode,
    beneficiaryHashHex: beneficiaryHashHex(canonical, salt),
  };
}

/**
 * A Venezuelan number is dialed with a leading `0` or the `+58` country code, so
 * the pattern anchors on those. Without the anchor any ten-digit run inside a
 * hash would look like a phone number.
 */
const RAW_PHONE_SOURCE = "(?:\\+?58[\\s.\\-]?|0)4\\d{2}[\\s.\\-]?\\d{3}[\\s.\\-]?\\d{4}";
const RAW_DOCUMENT_SOURCE = "\\b[VEJG][\\s.\\-]?\\d{6,9}(?:[\\s.\\-]?\\d)?\\b";

const RAW_PHONE_PATTERN = new RegExp(RAW_PHONE_SOURCE);
const RAW_DOCUMENT_PATTERN = new RegExp(RAW_DOCUMENT_SOURCE, "i");
const RAW_PHONE_PATTERN_ALL = new RegExp(RAW_PHONE_SOURCE, "g");
const RAW_DOCUMENT_PATTERN_ALL = new RegExp(RAW_DOCUMENT_SOURCE, "gi");

/**
 * Log-safety check: does this string look like it contains a raw phone number or
 * a raw identity document? Deliberately loose — a false positive costs one
 * reformulated message, a false negative costs personal data in a log.
 */
export function containsRawBeneficiaryPii(text: string): boolean {
  if (typeof text !== "string" || text.length === 0) return false;
  return RAW_PHONE_PATTERN.test(text) || RAW_DOCUMENT_PATTERN.test(text);
}

/** Replace every destination-like run with a fixed marker. */
export function scrubBeneficiaryPii(text: string): string {
  return text
    .replace(RAW_PHONE_PATTERN_ALL, "[redacted]")
    .replace(RAW_DOCUMENT_PATTERN_ALL, "[redacted]");
}

/**
 * Assertion for every boundary that writes a log, a note, an error detail or a
 * URL. Throws rather than returning a flag: a caller cannot forget to check it.
 */
export function assertNoRawBeneficiaryPii(text: string, label: string): void {
  if (containsRawBeneficiaryPii(text)) {
    throw new Error(`${label} would carry a raw Pago Movil identifier; refusing to emit it`);
  }
}
