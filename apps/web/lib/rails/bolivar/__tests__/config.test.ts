import assert from "node:assert/strict";
import test from "node:test";

import {
  BOLIVAR_API_KEY_ENV,
  BOLIVAR_BASE_URL_ENV,
  BOLIVAR_WEBHOOK_SECRET_ENV,
  BC_API_VERSION,
  SANDBOX_BASE_URL,
  assertSandboxBaseUrl,
  readBolivarConfig,
  readSandboxBaseUrl,
} from "../config";
import { BolivarRailError } from "../types";
import { PLACEHOLDER_SANDBOX_KEY } from "./fixtures";

test("no key means pilot mode, with no warning to shout about", () => {
  const config = readBolivarConfig({});
  assert.equal(config.mode, "piloto");
  assert.equal(config.apiKey, null);
  assert.equal(config.refusedRequest, false);
  assert.equal(
    config.warnings.some((warning) => warning.includes(BOLIVAR_API_KEY_ENV)),
    false,
  );
});

test("a blank key is pilot mode too", () => {
  const config = readBolivarConfig({ [BOLIVAR_API_KEY_ENV]: "   " });
  assert.equal(config.mode, "piloto");
});

test("a sandbox key opens the documented sandbox host", () => {
  const config = readBolivarConfig({ [BOLIVAR_API_KEY_ENV]: PLACEHOLDER_SANDBOX_KEY });
  assert.equal(config.mode, "sandbox");
  assert.equal(config.baseUrl, SANDBOX_BASE_URL);
  assert.equal(config.baseUrl, "https://qa.bolivarconnect.com/v1");
  assert.equal(BC_API_VERSION, "2026-11-03");
});

test("any host other than the sandbox is refused and the rail stays in pilot", () => {
  for (const host of [
    "https://api.bolivarconnect.com/v1",
    "https://qa.bolivarconnect.com/v2",
    "https://qa.bolivarconnect.com.evil.test/v1",
    "http://qa.bolivarconnect.com/v1",
    "https://qa.bolivarconnect.com:8443/v1",
    "not a url",
  ]) {
    const config = readBolivarConfig({
      [BOLIVAR_API_KEY_ENV]: PLACEHOLDER_SANDBOX_KEY,
      [BOLIVAR_BASE_URL_ENV]: host,
    });
    assert.equal(config.mode, "piloto", `"${host}" must not open the rail`);
    assert.equal(config.refusedRequest, true, `"${host}" must be reported as refused`);
    assert.equal(config.baseUrl, SANDBOX_BASE_URL);
    assert.equal(readSandboxBaseUrl(host), null);
  }
});

test("the documented sandbox base URL is accepted verbatim", () => {
  assert.equal(readSandboxBaseUrl(undefined), SANDBOX_BASE_URL);
  assert.equal(readSandboxBaseUrl(""), SANDBOX_BASE_URL);
  assert.equal(readSandboxBaseUrl("https://qa.bolivarconnect.com/v1"), SANDBOX_BASE_URL);
  assert.equal(readSandboxBaseUrl("https://QA.bolivarconnect.com/v1/"), SANDBOX_BASE_URL);
  assert.equal(readSandboxBaseUrl("https://qa.bolivarconnect.com"), SANDBOX_BASE_URL);
});

test("a production key is refused: this pilot moves no real money", () => {
  const config = readBolivarConfig({ [BOLIVAR_API_KEY_ENV]: "sk_live_placeholder_for_tests" });
  assert.equal(config.mode, "piloto");
  assert.equal(config.apiKey, null);
  assert.equal(config.refusedRequest, true);
  assert.equal(
    config.warnings.some((warning) => warning.includes(BOLIVAR_API_KEY_ENV)),
    true,
  );
});

test("a missing webhook secret is reported only when the rail is live", () => {
  const pilot = readBolivarConfig({});
  assert.equal(
    pilot.warnings.some((warning) => warning.includes(BOLIVAR_WEBHOOK_SECRET_ENV)),
    false,
  );

  const sandbox = readBolivarConfig({ [BOLIVAR_API_KEY_ENV]: PLACEHOLDER_SANDBOX_KEY });
  assert.equal(sandbox.webhookSecret, null);
  assert.equal(
    sandbox.warnings.some((warning) => warning.includes(BOLIVAR_WEBHOOK_SECRET_ENV)),
    true,
  );
});

test("the second lock refuses a non-sandbox base URL with a typed error", () => {
  assert.equal(assertSandboxBaseUrl("https://qa.bolivarconnect.com/v1"), SANDBOX_BASE_URL);
  for (const value of ["https://api.bolivarconnect.com/v1", "http://localhost:3000/v1", "nope"]) {
    assert.throws(
      () => assertSandboxBaseUrl(value),
      (error: unknown) => error instanceof BolivarRailError && error.code === "HOST_NOT_SANDBOX",
      `"${value}" must be refused`,
    );
  }
});
