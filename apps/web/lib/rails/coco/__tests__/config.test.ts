import assert from "node:assert/strict";
import test from "node:test";

import {
  assertPilotRailMode,
  COCO_BENEFICIARY_HASH_SALT_ENV,
  COCO_RAIL_MODE_ENV,
  readCocoConfig,
  PILOT_PLACEHOLDER_SALT,
} from "../config";
import { CocoRailError } from "../types";

test("the pilot default is simulated and needs no flag", () => {
  const config = readCocoConfig({});
  assert.equal(config.mode, "simulated");
  assert.equal(config.simulated, true);
  assert.equal(config.liveRejected, false);
  assert.equal(config.bridgeReadonlyExplicit, false);
  assert.deepEqual(
    config.warnings.filter((warning) => warning.includes(COCO_RAIL_MODE_ENV)),
    [],
  );
});

test("an empty value means simulated, not a crash and not a warning", () => {
  const config = readCocoConfig({ [COCO_RAIL_MODE_ENV]: "   " });
  assert.equal(config.mode, "simulated");
  assert.equal(
    config.warnings.filter((warning) => warning.includes(COCO_RAIL_MODE_ENV)).length,
    0,
  );
});

test("off is a supported, first-class mode", () => {
  const config = readCocoConfig({ [COCO_RAIL_MODE_ENV]: "off" });
  assert.equal(config.mode, "off");
  assert.equal(config.simulated, false);
  assert.equal(config.warnings.filter((warning) => warning.includes(COCO_RAIL_MODE_ENV)).length, 0);
});

test("bridge-readonly is reachable only by writing it explicitly", () => {
  const explicit = readCocoConfig({ [COCO_RAIL_MODE_ENV]: "BRIDGE-READONLY" });
  assert.equal(explicit.mode, "bridge-readonly");
  assert.equal(explicit.bridgeReadonlyExplicit, true);
  assert.equal(explicit.simulated, false);

  // No spelling of "read only" short of the exact value reaches it.
  for (const value of ["readonly", "read-only", "bridge", "read_only"]) {
    const config = readCocoConfig({ [COCO_RAIL_MODE_ENV]: value });
    assert.equal(config.mode, "simulated", `"${value}" must not open the probe mode`);
  }
});

test("every real-money request is refused and downgraded to simulated", () => {
  for (const value of [
    "live",
    "LIVE",
    "live-mainnet",
    "mainnet",
    "mainnet-beta",
    "polygon",
    "production",
    "prod",
    "real",
  ]) {
    const config = readCocoConfig({ [COCO_RAIL_MODE_ENV]: value });
    assert.equal(config.mode, "simulated", `"${value}" must fail closed`);
    assert.equal(config.simulated, true);
    assert.equal(config.liveRejected, true, `"${value}" must be reported as refused`);
    assert.equal(
      config.warnings.some((warning) => warning.includes(COCO_RAIL_MODE_ENV)),
      true,
      `"${value}" must surface a visible warning`,
    );
  }
});

test("garbage falls back to simulated with a warning", () => {
  for (const value of ["yolo", "1", "true", "simulate ", "simulated-mainnet"]) {
    const config = readCocoConfig({ [COCO_RAIL_MODE_ENV]: value });
    assert.equal(config.mode, "simulated", `"${value}" must not be trusted`);
    assert.equal(config.warnings.length > 0, true);
  }
});

test("a second lock rejects any mode outside the pilot union", () => {
  assert.equal(assertPilotRailMode("simulated"), "simulated");
  assert.equal(assertPilotRailMode("off"), "off");
  for (const value of ["live", "live-mainnet", "mainnet", "polygon"]) {
    assert.throws(
      () => assertPilotRailMode(value),
      (error: unknown) =>
        error instanceof CocoRailError && error.code === "MAINNET_BLOCKED_IN_PILOT",
      `"${value}" must be refused`,
    );
  }
});

test("the beneficiary salt is configured or a warned placeholder", () => {
  const fallback = readCocoConfig({});
  assert.equal(fallback.beneficiaryHashSalt, PILOT_PLACEHOLDER_SALT);
  assert.equal(
    fallback.warnings.some((warning) => warning.includes(COCO_BENEFICIARY_HASH_SALT_ENV)),
    true,
  );

  const configured = readCocoConfig({ [COCO_BENEFICIARY_HASH_SALT_ENV]: "  pilot-salt-1  " });
  assert.equal(configured.beneficiaryHashSalt, "pilot-salt-1");
  assert.equal(
    configured.warnings.some((warning) => warning.includes(COCO_BENEFICIARY_HASH_SALT_ENV)),
    false,
  );
});
