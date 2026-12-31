/** check:release-group-dates against a real two-commit history. Every date here is a fixture. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const GATE = "scripts/check-release-group-dates.mjs";
const REGISTER = "release/release-dates.json";
const DATED = { angular: { "0.26.4": "2030-01-01" }, iot: { "0.6.1": "2030-02-02" } };
const CHANGELOGS = { angular: ["0.26.4", "0.26.3"], iot: ["0.6.1", "0.6.0"] };
const ALLOWLIST = {
  releaseGroups: { core: {}, angular: {}, iot: {} },
  packages: ["angular", "iot"].map((g) => ({ name: `@fixture/${g}`, releaseGroup: g, directory: `packages/${g}` })),
};
const register = (groups) => JSON.stringify({ schemaVersion: 1, groups });

/** `null` leaves the register out; a string is written as it is. */
function run({ before = DATED, after = DATED, changelogs = CHANGELOGS, afterChangelogs = changelogs, base = "HEAD^", mutate = (s) => s }) {
  const dir = mkdtempSync(path.join(tmpdir(), "group-dates-history-"));
  const git = (...args) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  const write = (groups, logs) => {
    rmSync(path.join(dir, REGISTER), { force: true });
    if (groups !== null) writeFileSync(path.join(dir, REGISTER), typeof groups === "string" ? groups : register(groups));
    for (const [group, versions] of Object.entries(logs)) {
      mkdirSync(path.join(dir, "packages", group), { recursive: true });
      writeFileSync(path.join(dir, "packages", group, "CHANGELOG.md"), versions.map((v) => `## ${v}\n`).join("\n"));
    }
  };
  try {
    for (const d of ["release", "scripts/release"]) mkdirSync(path.join(dir, d), { recursive: true });
    for (const f of ["calendar-date.mjs", "dates.mjs"]) cpSync(path.join(repo, "scripts/release", f), path.join(dir, "scripts/release", f));
    writeFileSync(path.join(dir, GATE), mutate(readFileSync(path.join(repo, GATE), "utf8")));
    writeFileSync(path.join(dir, "release/publish-packages.json"), JSON.stringify(ALLOWLIST));
    git("init", "-q");
    write(before, changelogs);
    git("add", "-A");
    git("commit", "-qm", "baseline");
    write(after, afterChangelogs);
    git("add", "-A");
    git("commit", "-qm", "candidate", "--allow-empty");
    const r = spawnSync(process.execPath, [GATE, "--base", base], { cwd: dir, encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const expect = (options, status, says) => {
  const r = run(options);
  assert.equal(r.status, status, r.out);
  assert.match(r.out, says);
};

test("recorded dates that have not moved pass and are counted", () => expect({}, 0, /2 recorded dates unchanged/));
test("an empty baseline register passes and says there was nothing to compare", () =>
  expect({ before: { angular: {}, iot: {} } }, 0, /no recorded dates .* nothing to compare/));
test("a baseline older than the register passes and says so", () => expect({ before: null }, 0, /no register .* nothing to compare/));

for (const [group, version, next] of [["angular", "0.26.4", "0.26.5"], ["iot", "0.6.1", "0.6.2"]]) {
  const others = Object.fromEntries(Object.entries(DATED).filter(([g]) => g !== group));
  test(`a new ${group}-only date passes and is listed`, () =>
    expect(
      {
        after: { ...DATED, [group]: { [next]: "2030-03-03", ...DATED[group] } },
        afterChangelogs: { ...CHANGELOGS, [group]: [next, ...CHANGELOGS[group]] },
      },
      0,
      new RegExp(`2 recorded dates unchanged[^]*new: ${group} ${next.replaceAll(".", "\\.")} \\(2030-03-03\\)`),
    ));
  const FAULTS = {
    "rewritten date": { after: { ...DATED, [group]: { [version]: "2030-01-09" } } },
    "deleted entry": { after: { ...DATED, [group]: {} } },
    "deleted group": { after: others },
    "date moved to another group": { after: { ...others, [Object.keys(others)[0]]: { ...Object.values(others)[0], [version]: DATED[group][version] }, [group]: {} } },
    "unusable baseline date": { before: { ...DATED, [group]: { [version]: "2030-02-30" } }, after: { ...DATED, [group]: { [version]: "2030-02-30" } } },
  };
  for (const [name, fault] of Object.entries(FAULTS)) {
    const named = new RegExp(`${group} ${version.replaceAll(".", "\\.")} is `);
    test(`${group}: a ${name} fails and is named`, () => expect(fault, 1, named));
    test(`${group}: a ${name} still cannot pass with its error removed`, () =>
      expect(
        {
          ...fault,
          // A date moved out of its group can also look like a gap or a new entry; only the history error is removed.
          mutate: (source) => {
            const anchor = '  if (state !== "unchanged") {\n';
            assert.equal(source.split(anchor).length, 2, "the history check has moved");
            return source.replace(anchor, "  if (false) {\n");
          },
        },
        2,
        /tally and the enforcement have come apart/,
      ));
  }
}

test("a released version left undated after a dated one is named", () =>
  expect({ changelogs: { ...CHANGELOGS, angular: ["0.26.5", "0.26.4", "0.26.3"] } }, 1, /angular 0\.26\.5 is missing/));
test("a version only this change adds is not called missing", () =>
  expect({ afterChangelogs: { ...CHANGELOGS, angular: ["0.26.5", ...CHANGELOGS.angular] } }, 0, /2 recorded dates unchanged/));
test("versions older than the first recorded date are listed, not failed", () => expect({}, 0, /undated.*angular 0\.26\.3, iot 0\.6\.0/));
test("a new entry must be a calendar date", () =>
  expect({ after: { ...DATED, iot: { ...DATED.iot, "0.6.2": "2030-02-30" } } }, 1, /iot 0\.6\.2: "2030-02-30" is not a calendar date/));
test("a new entry must name a known group", () => expect({ after: { ...DATED, ios: { "1.0.0": "2030-03-03" } } }, 1, /"ios" is not a non-core/));
test("a core entry is refused", () => expect({ after: { ...DATED, core: { "1.0.0": "2030-03-03" } } }, 2, /declares a "core" group/));
test("a deleted register fails", () => expect({ after: null }, 1, /does not exist/));
test("an unreadable register fails", () => expect({ after: "{" }, 2, /in this tree is unreadable/));
test("an unreadable baseline register fails", () => expect({ before: "{" }, 2, /at HEAD\^ .* is unreadable/));
test("HEAD is not a baseline", () => expect({ base: "HEAD" }, 2, /Nothing was compared/));
test("a baseline that does not resolve fails", () => expect({ base: "no-such-ref" }, 2, /Nothing was compared/));
