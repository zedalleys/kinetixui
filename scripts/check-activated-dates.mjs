/**
 * check-activated-dates.mjs — an activated release note's DATE is immutable.
 *
 * WHY THIS IS A SEPARATE GATE
 *
 * check:release-note-sync proves an activated entry still says what its curated note says. It
 * cannot prove the DATE, and it says so: the writer stamps today when it re-activates a note for
 * comparison, while the file keeps the day it was really activated, so the comparison normalises
 * BOTH sides to the page's own date before diffing. That is correct for what that check is for —
 * and it means an edit to a published entry's `date` passes it untouched. The note JSON carries no
 * date either. So nothing in the tree witnesses the date of an already-published release.
 *
 * The only witness is history. This gate reads `apps/web/src/lib/releases.ts` from a DISTINCT
 * baseline commit and asserts that every version present there still carries the same date here.
 *
 * WHAT MAKES A BASELINE REAL
 *
 * Two degenerate states look exactly like a pass and are neither:
 *
 *   MISSING    the baseline ref does not resolve, or holds no releases.ts. Nothing was compared.
 *   SELF       the baseline resolves to HEAD. A file compared with itself is equal by construction.
 *   EMPTY      the baseline holds an entry that carries NO usable date. `null !== null` is false, so
 *              the comparison succeeded without ever looking at a date. M648-DATE-01: two distinct
 *              history snapshots naming a version with no `date:` yielded `1 activated date
 *              unchanged`, exit 0, having compared no actual value. A version with no historical
 *              date is not evidence of an unchanged date; it is the absence of evidence.
 *   NONE       every baseline entry was unusable, so nothing was compared and no error was raised.
 *
 * All EXIT NON-ZERO here. A check that reports success when it had nothing to check against is
 * not a check; it is a green light wired to the wall. Reporting them as NOT CHECKED and exiting 0
 * is the same failure wearing better manners.
 *
 *   node scripts/check-activated-dates.mjs [--base <ref>] [repoRoot]
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { DATE_SHAPE, isCalendarDate } from "./release/calendar-date.mjs";

const argv = process.argv.slice(2);
const baseArg = argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : null;
const root = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--base")[0] ?? process.cwd();
const FILE = "apps/web/src/lib/releases.ts";

const git = (args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function resolve(ref) {
  try { return git(["rev-parse", "--verify", `${ref}^{commit}`]); } catch { return null; }
}

/** version -> date, from a releases.ts source. */
function dates(source) {
  const out = new Map();
  const block = source.slice(source.indexOf("export const RELEASES"));
  for (const entry of block.split(/\n  \{\n    version: "/).slice(1)) {
    const version = entry.slice(0, entry.indexOf('"'));
    const date = entry.match(/\n    date: "([^"]+)"/)?.[1] ?? null;
    out.set(version, date);
  }
  return out;
}

const head = resolve("HEAD");
if (!head) {
  console.error("check:activated-dates: HEAD does not resolve — there is nothing to check.");
  process.exit(2);
}

// A distinct base, chosen explicitly or found. On a branch that is origin/main itself, the parent
// commit is the distinct base; on a topic branch, origin/main is.
const candidates = baseArg ? [baseArg] : ["origin/main", "HEAD^"];
let base = null;
for (const ref of candidates) {
  const sha = resolve(ref);
  if (sha && sha !== head) { base = { ref, sha }; break; }
  if (sha === head && baseArg) {
    console.error(
      `check:activated-dates: --base ${baseArg} resolves to HEAD (${head.slice(0, 8)}). ` +
        `Comparing a file with itself proves nothing; give a distinct baseline.`,
    );
    process.exit(2);
  }
}
if (!base) {
  console.error(
    `check:activated-dates: no distinct baseline — tried ${candidates.join(", ")}, none resolved to a ` +
      `commit other than HEAD (${head.slice(0, 8)}). Nothing was compared, so this is a failure, not a pass.`,
  );
  process.exit(2);
}

let baseSource;
try {
  baseSource = git(["show", `${base.sha}:${FILE}`]);
} catch {
  console.error(`check:activated-dates: ${base.ref} (${base.sha.slice(0, 8)}) holds no ${FILE}. Nothing was compared.`);
  process.exit(2);
}
const was = dates(baseSource);
if (was.size === 0) {
  console.error(`check:activated-dates: ${base.ref} holds ${FILE} but no RELEASES entries. Nothing was compared.`);
  process.exit(2);
}

const now = dates(readFileSync(path.join(root, FILE), "utf8"));
const errors = [];
/** One record per entry the loop actually compares. The tally this gate prints is derived from
 *  these, never counted beside them — see the accounting below. */
const verdicts = [];

/** A date a comparison can actually rest on. Anything else is not a value to compare; it is a hole.
 *  The shape is necessary but not sufficient, and the predicate that decides it lives in
 *  scripts/release/calendar-date.mjs so that it can be tested — see
 *  scripts/release/test/calendar-date.test.mjs. */
const USABLE_DATE = { test: (v) => isCalendarDate(v) };

for (const [version, before] of was) {
  const after = now.get(version);
  if (after === undefined) {
    verdicts.push({ version, state: "deleted" });
    errors.push(
      `${version} was in ${FILE} at ${base.ref} and is gone. A published release's note is not deleted; ` +
        `removing it also removes it from every check that reads this file.`,
    );
    continue;
  }
  // EMPTY: a baseline entry with no usable date earns no compared count. Without this the loop
  // compares null with null, finds them equal, and reports a date as verified unchanged when no
  // date was ever read on either side.
  if (before === null || !USABLE_DATE.test(before)) {
    verdicts.push({ version, state: "without a usable baseline date" });
    errors.push(
      `${version}: the baseline at ${base.ref} (${base.sha.slice(0, 8)}) carries no usable date ` +
        `(${before === null ? "<missing>" : JSON.stringify(before)}` +
        `${before !== null && DATE_SHAPE.test(before) ? " — that is a well-formed string naming a day that does not exist on the calendar" : ""}). ` +
        `There is no historical value to ` +
        `compare against, so this cannot be counted as compared evidence. Either the baseline is not ` +
        `the one intended, or this entry's date was never recorded.`,
    );
    continue;
  }
  // The count and the enforcement have to come from ONE value. A bare `compared++` standing beside a
  // separate `if (before !== after)` can outlive it: with the push below deleted and a rewritten date
  // present, this gate printed "43 activated dates unchanged" and exited 0. Measured, M5.85.
  const state = before === after ? "unchanged" : "changed";
  verdicts.push({ version, state });
  if (state !== "unchanged") {
    errors.push(
      `${version}: date was ${before ?? "<missing>"} at ${base.ref} (${base.sha.slice(0, 8)}) and is now ` +
        `${after ?? "<missing>"}. An activated release note's date is the day it went out; it is not edited ` +
        `afterwards. check:release-note-sync cannot see this — it normalises the date away on both sides.`,
    );
  }
}

if (errors.length) {
  console.error(errors.map((e) => `  ✗ ${e}`).join("\n"));
  console.error(`\ncheck:activated-dates failed (${errors.length}).`);
  process.exit(1);
}
// APART: the line below claims N dates are UNCHANGED. That claim is derived from the recorded
// verdicts and refused while any verdict contradicts it, so removing an enforcement above no longer
// buys a green run — this is what fails instead. Every baseline entry must hold a verdict, because a
// deleted entry used to leave the loop unrecorded: with its error push gone too, this gate printed
// "45 activated dates unchanged" over a baseline of 46 and exited 0. Measured, M5.86.
const judged = new Set(verdicts.map((v) => v.version));
const unjudged = [...was.keys()].filter((v) => !judged.has(v));
const contradicting = verdicts.filter((v) => v.state !== "unchanged");
if (unjudged.length || contradicting.length) {
  const found = [
    ...contradicting.map((v) => `${v.version} is ${v.state}`),
    ...unjudged.map((v) => `${v} was never judged`),
  ];
  console.error(
    `check:activated-dates: ${found.join("; ")}, and yet no error was raised. The tally and the ` +
      `enforcement have come apart, so neither can be trusted. This is a failure, not a pass.`,
  );
  process.exit(2);
}
const compared = verdicts.length;

// NONE: every baseline entry was skipped and nothing raised an error. A run that compared zero
// dates is the same green-light-wired-to-the-wall this gate exists to refuse.
if (compared === 0) {
  console.error(
    `check:activated-dates: ${was.size} baseline entr${was.size === 1 ? "y" : "ies"} at ${base.ref} ` +
      `(${base.sha.slice(0, 8)}), but ZERO dates were compared. Nothing was checked, so this is a ` +
      `failure, not a pass.`,
  );
  process.exit(2);
}
const added = [...now.keys()].filter((v) => !was.has(v));
console.log(
  `check:activated-dates ok — ${compared} activated date${compared === 1 ? "" : "s"} unchanged against ` +
    `${base.ref} (${base.sha.slice(0, 8)})` +
    (added.length ? `; ${added.length} new entr${added.length === 1 ? "y" : "ies"} (${added.join(", ")}) not yet activated` : "") +
    ".",
);
