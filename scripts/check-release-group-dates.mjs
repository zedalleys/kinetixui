/**
 * check-release-group-dates.mjs — a recorded Angular or IoT release date is immutable.
 *
 * check:activated-dates protects core dates, which live in RELEASES. Every other release group keeps
 * its dates in release/release-dates.json, which that gate never reads: a recorded Angular date could
 * be rewritten or deleted and it still reported every date unchanged. Preflight does read the
 * register, but only for the version being published, so it cannot see an earlier one move.
 *
 * Against a distinct baseline commit, this gate requires:
 *   1. every date recorded at the baseline is still recorded, unchanged, under the same group;
 *   2. every new date names a known non-core group and a real calendar day;
 *   3. once a group has a recorded date, no later version already released at the baseline is left
 *      undated. Versions older than a group's first recorded date predate the register. They are
 *      listed, not failed: their dates were never recorded here and are not invented.
 *
 * An empty register at the baseline is a true state, not a missing check, and is reported as such.
 * A baseline that cannot be resolved, or is HEAD itself, proves nothing and fails.
 *
 *   node scripts/check-release-group-dates.mjs [--base <ref>] [repoRoot]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isCalendarDate } from "./release/calendar-date.mjs";
import { readGroupDates } from "./release/dates.mjs";

const NAME = "check:release-group-dates";
const REGISTER = "release/release-dates.json";
const argv = process.argv.slice(2);
const baseArg = argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : null;
const root = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--base")[0] ?? process.cwd();

const cannotCheck = (message) => {
  console.error(`${NAME}: ${message} Nothing was compared, so this is a failure, not a pass.`);
  process.exit(2);
};
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const resolve = (ref) => {
  try { return git("rev-parse", "--verify", `${ref}^{commit}`).trim(); } catch { return null; }
};

const head = resolve("HEAD");
if (!head) cannotCheck("HEAD does not resolve.");
const candidates = baseArg ? [baseArg] : ["origin/main", "HEAD^"];
const base = candidates.map((ref) => ({ ref, sha: resolve(ref) })).find(({ sha }) => sha && sha !== head);
if (!base) cannotCheck(`no baseline distinct from HEAD (${head.slice(0, 8)}); tried ${candidates.join(", ")}.`);
const at = `${base.ref} (${base.sha.slice(0, 8)})`;

/** A file at the baseline, or null only when git says that path is not in that tree. */
function atBase(file) {
  if (!git("ls-tree", "--name-only", base.sha, "--", file).trim()) return null;
  return git("show", `${base.sha}:${file}`);
}

/** The baseline register, read by the same validation the release tooling applies to the current one. */
function baselineGroups() {
  const source = atBase(REGISTER);
  if (source === null) return null;
  const dir = mkdtempSync(path.join(tmpdir(), "release-group-dates-"));
  try {
    mkdirSync(path.join(dir, path.dirname(REGISTER)), { recursive: true });
    writeFileSync(path.join(dir, REGISTER), source);
    return readGroupDates(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const read = (label, load) => {
  try { return load(); } catch (error) { return cannotCheck(`the register ${label} is unreadable: ${error.message}`); }
};
const was = read(`at ${at}`, baselineGroups);
const now = read("in this tree", () => readGroupDates(root));
if (now === null) {
  console.error(`  ✗ ${REGISTER} does not exist, so no Angular or IoT publication date is recorded.\n\n${NAME} failed (1).`);
  process.exit(1);
}

const entries = (groups) =>
  Object.entries(groups ?? {}).flatMap(([group, versions]) =>
    Object.entries(versions ?? {}).map(([version, date]) => ({ group, version, date })));
const dateNow = (group, version) =>
  Object.hasOwn(now, group) && Object.hasOwn(now[group] ?? {}, version) ? now[group][version] : undefined;

const errors = [];
const recorded = entries(was);

// 1. One verdict per baseline entry. The success line is derived from these, so removing an error
//    below cannot by itself turn a changed or deleted date green.
const verdicts = new Map();
for (const { group, version, date } of recorded) {
  const after = dateNow(group, version);
  const state =
    after === undefined ? "deleted" : !isCalendarDate(date) ? "without a usable baseline date" : after === date ? "unchanged" : "changed";
  verdicts.set(`${group} ${version}`, state);
  if (state !== "unchanged") {
    errors.push(
      `${group} ${version} is ${state}: ${JSON.stringify(date)} at ${at}, ${after === undefined ? "absent" : JSON.stringify(after)} now. ` +
        `A recorded publication date is not edited or removed afterwards.`,
    );
  }
}

// 2. New entries.
const allowlist = JSON.parse(readFileSync(path.join(root, "release/publish-packages.json"), "utf8"));
const known = Object.keys(allowlist.releaseGroups).filter((group) => group !== "core");
const added = entries(now).filter(({ group, version }) => !verdicts.has(`${group} ${version}`));
for (const { group, version, date } of added) {
  if (!known.includes(group)) errors.push(`${group} ${version}: "${group}" is not a non-core release group (${known.join(", ")}).`);
  if (!isCalendarDate(date)) errors.push(`${group} ${version}: ${JSON.stringify(date)} is not a calendar date.`);
}

// 3. Gaps. The changelog heading order, newest first, is the release order; versions are not compared.
const undated = [];
for (const group of known) {
  for (const { name, directory } of allowlist.packages.filter((pkg) => pkg.releaseGroup === group)) {
    const changelog = atBase(`${directory}/CHANGELOG.md`);
    if (changelog === null) continue;
    const released = [...changelog.matchAll(/^## (\d+\.\d+\.\d+\S*)\s*$/gm)].map((m) => m[1]);
    const oldestDated = released.findLastIndex((version) => dateNow(group, version) !== undefined);
    released.forEach((version, i) => {
      if (dateNow(group, version) !== undefined) return;
      if (i < oldestDated) {
        errors.push(`${group} ${version} is missing: ${name}'s changelog at ${at} lists it after a dated version, and ${REGISTER} has no date for it.`);
      } else {
        undated.push(`${group} ${version}`);
      }
    });
  }
}

if (errors.length) {
  console.error(errors.map((e) => `  ✗ ${e}`).join("\n"));
  console.error(`\n${NAME} failed (${errors.length}).`);
  process.exit(1);
}
const unproved = recorded.map(({ group, version }) => `${group} ${version}`).filter((key) => verdicts.get(key) !== "unchanged");
if (unproved.length) {
  console.error(
    `${NAME}: ${unproved.map((key) => `${key} is ${verdicts.get(key) ?? "unjudged"}`).join("; ")}, and yet no error was raised. ` +
      `The tally and the enforcement have come apart. This is a failure, not a pass.`,
  );
  process.exit(2);
}

console.log(
  recorded.length
    ? `${NAME} ok — ${recorded.length} recorded date${recorded.length === 1 ? "" : "s"} unchanged against ${at}.`
    : `${NAME} ok — ${was === null ? "no register" : "no recorded dates"} at ${at}, so there was nothing to compare yet.`,
);
if (added.length) console.log(`  new: ${added.map((e) => `${e.group} ${e.version} (${e.date})`).join(", ")}`);
if (undated.length) console.log(`  undated, older than the group's first recorded date or before any: ${undated.join(", ")}`);
