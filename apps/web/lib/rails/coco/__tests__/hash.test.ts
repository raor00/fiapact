import assert from "node:assert/strict";
import test from "node:test";

import { sha256Hex } from "../hash";

test("sha256 matches the published vectors", () => {
  assert.equal(
    sha256Hex(""),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  );
  assert.equal(
    sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  assert.equal(
    sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
  );
});

test("sha256 spans the padding boundaries (55, 56, 64 bytes)", () => {
  for (const length of [54, 55, 56, 57, 63, 64, 65, 119, 120]) {
    const digest = sha256Hex("a".repeat(length));
    assert.match(digest, /^[0-9a-f]{64}$/, `length ${length} must produce a 64-char hex digest`);
  }
  assert.notEqual(sha256Hex("a".repeat(55)), sha256Hex("a".repeat(56)));
});

test("sha256 hashes UTF-8, not code units", () => {
  // "é" as a single code point must not hash the same as two Latin-1 bytes.
  assert.notEqual(sha256Hex("é"), sha256Hex("e\u0301"));
  assert.match(sha256Hex("J-0000****-0"), /^[0-9a-f]{64}$/);
});
