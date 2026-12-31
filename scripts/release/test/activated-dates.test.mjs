/**
 * activated-dates.test.mjs — check:activated-dates against a real two-commit history.
 *
 * The gate prints how many published dates are unchanged. Each fault below is run twice: against the
 * gate as written, which must name the entry, and against a copy whose error push for that fault has
 * been removed, which must still refuse to report success. The second arm is the one that was
 * missing: a deleted entry left the loop unrecorded, so the gate reported the remaining dates and
 * exited 0.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const GATE = "scripts/check-activated-dates.mjs";
const FILE = "apps/web/src/lib/releases.ts";
const PUBLISHED = { "0.3.0": "2026-03-03", "0.2.0": "2026-02-02", "0.1.0": "2026-01-01" };

const source = (dates) =>
  `export const RELEASES: Release[] = [\n${Object.entries(dates)
    .map(([version, date]) => `  {\n    version: "${version}",\n${date === null ? "" : `    date: "${date}",\n`}    breaking: [],\n  },\n`)
    .join("")}];\n`;

/** Removes the error push that follows `anchor`, and fails if there is not exactly one to remove. */
function withoutPush(gate, anchor) {
  assert.equal(gate.split(anchor).length, 2, `the gate no longer contains ${JSON.stringify(anchor)} exactly once`);
  const from = gate.indexOf("    errors.push(", gate.indexOf(anchor));
  const to = gate.indexOf("\n    );\n", from) + "\n    );\n".length;
  assert.ok(from > 0 && to > from, "no error push found to remove");
  return gate.slice(0, from) + gate.slice(to);
}

function run({ before = PUBLISHED, after, anchor }) {
  const dir = mkdtempSync(path.join(tmpdir(), "activated-dates-"));
  const git = (...args) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  try {
    mkdirSync(path.join(dir, path.dirname(FILE)), { recursive: true });
    mkdirSync(path.join(dir, "scripts/release"), { recursive: true });
    cpSync(path.join(repo, "scripts/release/calendar-date.mjs"), path.join(dir, "scripts/release/calendar-date.mjs"));
    const gate = readFileSync(path.join(repo, GATE), "utf8");
    writeFileSync(path.join(dir, GATE), anchor ? withoutPush(gate, anchor) : gate);
    git("init", "-q");
    writeFileSync(path.join(dir, FILE), source(before));
    git("add", ".");
    git("commit", "-qm", "published");
    writeFileSync(path.join(dir, FILE), source(after));
    git("commit", "-qam", "candidate", "--allow-empty");
    const r = spawnSync(process.execPath, [GATE, "--base", "HEAD^"], { cwd: dir, encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("published dates that are all present and unchanged pass, and a new entry is not counted", () => {
  const r = run({ after: { "0.4.0": "2026-04-04", ...PUBLISHED } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /3 activated dates unchanged/);
  assert.match(r.out, /1 new entry \(0\.4\.0\)/);
});

const { "0.2.0": _gone, ...DELETED } = PUBLISHED;
const FAULTS = [
  { name: "a rewritten date", after: { ...PUBLISHED, "0.2.0": "2026-02-03" }, anchor: '  if (state !== "unchanged") {\n', says: /0\.2\.0/ },
  { name: "a deleted entry", after: DELETED, anchor: "  if (after === undefined) {\n", says: /0\.2\.0/ },
  { name: "an unusable baseline date", before: { ...PUBLISHED, "0.2.0": "2026-02-30" }, after: { ...PUBLISHED, "0.2.0": "2026-02-30" }, anchor: "  if (before === null || !USABLE_DATE.test(before)) {\n", says: /0\.2\.0/ },
];

for (const { name, before, after, anchor, says } of FAULTS) {
  test(`${name} fails and is named`, () => {
    const r = run({ before, after });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, says);
  });
  test(`${name} still cannot pass once its error push is removed`, () => {
    const r = run({ before, after, anchor });
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, says);
    assert.match(r.out, /tally and the enforcement have come apart/);
  });
}
