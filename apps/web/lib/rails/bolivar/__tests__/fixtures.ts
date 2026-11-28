/**
 * Test doubles for the bolívar lane.
 *
 * No network, no key, no clock: every test injects the response a documented call
 * would return, and reads back exactly what the client put on the wire. The
 * "key" below is a made-up sandbox-shaped string, not a credential: the rail only
 * checks the `sk_test_` prefix, and nothing here is ever sent anywhere.
 */

import type { BolivarFetchLike, BolivarFetchResponse } from "../client";
import type { BolivarConfig } from "../config";
import { readBolivarConfig } from "../config";

/** Sandbox-shaped placeholder. Not a key, not valid, never transmitted. */
export const PLACEHOLDER_SANDBOX_KEY = "sk_test_placeholder_for_tests_only";

export const PLACEHOLDER_WEBHOOK_SECRET = "whsec_placeholder_for_tests_only";

export type RecordedCall = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
};

export type FakeAnswer = { status: number; body?: unknown; text?: string };

/**
 * A `fetch` that records every call and answers from a handler. `calls.length` is
 * the assertion used for "pilot mode makes zero requests".
 */
export function createFakeFetch(
  handler: (call: RecordedCall) => FakeAnswer,
): { fetchImpl: BolivarFetchLike; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchImpl: BolivarFetchLike = async (url, init) => {
    const call: RecordedCall = {
      url,
      method: init.method,
      headers: init.headers,
      body: init.body,
    };
    calls.push(call);
    const answer = handler(call);
    const text = answer.text ?? JSON.stringify(answer.body ?? {});
    const response: BolivarFetchResponse = {
      status: answer.status,
      ok: answer.status >= 200 && answer.status < 300,
      text: async () => text,
    };
    return response;
  };
  return { fetchImpl, calls };
}

/** A fetcher that must never be called: pilot mode, refused hosts. */
export function createForbiddenFetch(): { fetchImpl: BolivarFetchLike; calls: RecordedCall[] } {
  return createFakeFetch((call) => {
    throw new Error(`unexpected network call: ${call.method} ${call.url}`);
  });
}

export function sandboxConfig(overrides: Partial<BolivarConfig> = {}): BolivarConfig {
  const base = readBolivarConfig({
    BOLIVAR_CONNECT_API_KEY: PLACEHOLDER_SANDBOX_KEY,
    BOLIVAR_CONNECT_WEBHOOK_SECRET: PLACEHOLDER_WEBHOOK_SECRET,
  });
  return { ...base, ...overrides };
}

export function pilotConfig(): BolivarConfig {
  return readBolivarConfig({});
}

/** A documented quote answer, reduced to the fields the lane reads. */
export function quoteBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "70ec44b5-c1df-45b1-86fe-8f92c3959689",
    fixed: "spend",
    spend: { asset: "USDC", amount: "10000000" },
    deliver: { asset: "BS", amount: "378100" },
    fee: { asset: "BS", amount: "3781" },
    rate: { value: "37.81", market: "38", spread_bps: 50 },
    status: "open",
    expires_at: "2099-01-01T00:00:00.000Z",
    created_at: "2026-11-28T00:00:00.000Z",
    ...overrides,
  };
}

/** A documented payout answer in the usual `submitted` shape. */
export function payoutBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "89920401-26da-4f69-b57d-bc20e0366ce2",
    status: "submitted",
    asset: "BS",
    amount: "378100",
    feeAmount: "3781",
    totalDebited: "381881",
    method: "pago_movil",
    methodRequested: "pago_movil",
    methodChanged: false,
    message: "La red de pago aceptó el envío y todavía no lo ha liquidado.",
    bankReference: null,
    reference: "TEST:SUBMITTED",
    ...overrides,
  };
}

/** `GET /v1/tenant/me` as a sandbox account answers it. */
export function keyContextBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tenantId: "3f1a0c22-9b41-4a77-8f0e-6d2c5b7a1e34",
    name: "Fiapact piloto",
    mode: "test",
    environment: "sandbox",
    scopes: [
      "quotes:write",
      "beneficiaries:write",
      "payments:read",
      "payments:write",
      "treasury:read",
      "events:read",
    ],
    ...overrides,
  };
}

/** `GET /v1/tenant/capabilities`: the funding model decides the quote shape. */
export function capabilitiesBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { funding: { model: "own_account" }, ...overrides };
}

/** `GET /v1/prefondeos/condiciones` as a sandbox account answers it. */
export function conditionsBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    red: null,
    direccion: null,
    simulado: true,
    cotizable: true,
    prefondeoPruebas: {
      id: "6b0f2c11-8a19-4c7d-9d3e-2f0a7b6c5d41",
      saldoBs: "1000000",
      bsCargado: "1000000",
      tasa: "924.52310000",
      caducaEn: "2099-01-01T00:00:00.000Z",
    },
    activo: "USDC",
    tasaIndicativa: "924.52310000",
    venceEnMinutos: 30,
    minimoUsdt: "1000000",
    maximoUsdt: "1000000000",
    ticketsAbiertos: 0,
    maxTicketsAbiertos: 3,
    ...overrides,
  };
}

/** The documented error envelope. */
export function errorBody(code: string, status = 422): FakeAnswer {
  return {
    status,
    body: {
      error: { type: "invalid_request_error", code, message: code, request_id: "req_test" },
    },
  };
}
