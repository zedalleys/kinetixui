import assert from "node:assert/strict";
import { it } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { readGroupDates } from "../dates.mjs";

function withRegister(body) {
  const dir = mkdtempSync(path.join(tmpdir(), "rel-dates-"));
  mkdirSync(path.join(dir, "release"), { recursive: true });
  try {
    return (contents) => {
      if (contents !== null) writeFileSync(path.join(dir, "release/release-dates.json"), contents);
      return body(dir);
    };
  } finally {
    process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  }
}
const read = withRegister((dir) => readGroupDates(dir));

it("returns null when the register is absent", () => {
  assert.equal(read(null), null);
});

it("reads a schemaVersion 1 register", () => {
  assert.deepEqual(read('{"schemaVersion":1,"groups":{"angular":{"0.26.4":"2026-10-13"}}}'), {
    angular: { "0.26.4": "2026-10-13" },
  });
});

it("refuses a schema version it does not read", () => {
  assert.throws(() => read('{"schemaVersion":2,"groups":{}}'), /schemaVersion 2; this tooling reads 1/);
});

it("refuses a register with no groups object", () => {
  assert.throws(() => read('{"schemaVersion":1}'), /needs a "groups" object/);
});

it("refuses a second home for core dates", () => {
  assert.throws(
    () => read('{"schemaVersion":1,"groups":{"core":{"0.28.1":"2026-12-26"}}}'),
    /Core dates live in apps\/web\/src\/lib\/releases\.ts/,
  );
});
