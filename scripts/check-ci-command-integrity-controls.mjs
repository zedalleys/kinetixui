#!/usr/bin/env node
/**
 * check-ci-command-integrity-controls.mjs — proves the command-integrity gate can fail.
 *
 * The gate's controls used to live in handoff packets, which means the repository could not run
 * them: a green gate came with no evidence, inside CI, that it detects anything. Each fixture in
 * scripts/ci-fixtures/ is a complete, valid workflow carrying one named condition, and this runner
 * asserts the gate's verdict on each — in BOTH directions, because a fault wrongly accepted and a
 * legitimate state wrongly rejected are both failures.
 *
 * Expected verdicts are stated here rather than inferred from the filename: a name is not
 * provenance, and `-before`/`-after` says nothing a reader can check.
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

/** reject: the gate must exit non-zero. accept: it must exit zero. */
const EXPECTED = {
  "p1a-shell-before":                     ["reject", "a custom shell template written BEFORE the run body"],
  "p1b-shell-after":                      ["reject", "the same template written AFTER it — mapping keys are unordered"],
  "p2a-errexit-before":                   ["accept", "set -e restored before the substantive command"],
  "p2b-errexit-after":                    ["accept", "set -e restored in the body"],
  "p3-inbody-restore-after":              ["accept", "errexit turned off and back on around a tolerated command"],
  "p4-singleline-after":                  ["reject", "a single-line run that discards its exit status"],
  "p5-isolation":                         ["accept", "an unrelated job's shell does not reach the required one"],
  "p6-shell-text-in-body":                ["accept", "the word shell inside a script body is not a shell declaration"],
  "p7-keyword-after":                     ["accept", "GitHub's own `shell: bash` keyword keeps errexit"],
  "p8-isolation-no-leak-forward":         ["accept", "a step's shell does not leak to the next step"],
  "p9-isolation-no-leak-safe":            ["reject", "and the leak does not rescue a step that has none"],
  "p10-step-if-after":                    ["reject", "a step's `if: false` written AFTER its run body"],
  "p11-job-if-after-steps":               ["reject", "a job's `if: false` written AFTER its steps"],
  "p12-needs-after-steps":                ["reject", "a prerequisite that never runs, with both keys written after the steps"],
  "p13-if-text-in-body":                  ["accept", "the word if inside a script body is not a condition"],
  "p14-body-text-does-not-rescue":        ["reject", "and a script body cannot overwrite the step's real condition"],
  "p15-step-if-always-after":             ["accept", "an always-true condition after the body is legitimate"],
  "p16-step-if-quoted-key":               ["reject", "a step condition whose key is quoted"],
  "p17-step-if-spaced-colon":             ["reject", "a step condition with a space before the colon"],
  "p18-job-if-quoted-key":                ["reject", "a job condition whose key is quoted"],
  "p19-tolerated-expression":             ["reject", "continue-on-error written as an expression"],
  "p20-tolerated-quoted":                 ["reject", "continue-on-error written as a quoted string"],
  "p21-tolerated-false":                  ["accept", "continue-on-error: false keeps the failure"],
  "p22-odd-key-text-in-body":             ["accept", "a quoted key inside a script body is not a key"],
  "p23-job-if-after-deep-comment":        ["reject", "a job condition under a comment indented deeper than it"],
  "p24-step-if-before-shallow-comment":   ["reject", "a step condition above a comment shallower than the step"],
  "p25-job-if-after-shallow-comment":     ["reject", "a job condition under a comment at the first column"],
  "p26-needs-list-with-comment":          ["reject", "a skipped prerequisite in a list that holds a comment"],
  "p27-comments-everywhere":              ["accept", "comments at any indentation change nothing by themselves"],
  "ci-job-level-bare-default-shell":      ["reject", "jobs.<id>.defaults.run.shell: bash {0} reaches every step"],
  "ci-workflow-level-bare-default-shell": ["reject", "the workflow-level spelling of the same default"],
  "ci-safe-job-default-shell":            ["accept", "a job default that keeps errexit is a legitimate override"],
};

/* Floors, as LITERALS. The first version of this guard compared `ran` against
   `Object.keys(EXPECTED).length`, so emptying EXPECTED made the expectation 0 too, 0 === 0 passed,
   and it printed "ok — 0 control(s)" and exited 0. A floor derived from the thing it guards is not
   a floor. These must be raised by hand when a control is added, which is the point: adding a
   fixture without claiming it is then a visible omission. */
const FLOOR_TOTAL = 32;
const FLOOR_REJECTS = 19;

const root = process.cwd();
const gate = path.join(root, "scripts/check-ci-command-integrity.mjs");
const live = path.join(root, ".github/workflows/ci.yml");
const dir = path.join(root, "scripts/ci-fixtures");
const held = path.join(root, ".ci-command-integrity-controls.held");

const refuse = (why) => { console.error(`CONTROLS CANNOT RUN: ${why}`); process.exit(3); };
if (!existsSync(gate)) refuse("the gate is absent; there is nothing to control");
if (!existsSync(live)) refuse("no .github/workflows/ci.yml to substitute for");

const declared = Object.keys(EXPECTED).length;
if (declared < FLOOR_TOTAL) refuse(`the control table declares ${declared} control(s); at least ${FLOOR_TOTAL} are required. A table that lost entries cannot pass.`);
const rejects = Object.values(EXPECTED).filter(([v]) => v === "reject").length;
if (rejects < FLOOR_REJECTS) refuse(`only ${rejects} control(s) assert a rejection; at least ${FLOOR_REJECTS} are required. A table whose faults were all turned into acceptances proves nothing.`);
for (const name of Object.keys(EXPECTED)) {
  if (!existsSync(path.join(dir, `${name}.ci.yml`))) refuse(`fixture missing: ${name}.ci.yml`);
}

copyFileSync(live, held);
const run = () => {
  try { execFileSync(process.execPath, [gate], { cwd: root, stdio: "pipe" }); return 0; }
  catch (e) { return e.status ?? 1; }
};

let ran = 0, wrong = 0;
const lines = [];
try {
  for (const [name, [verdict, why]] of Object.entries(EXPECTED)) {
    writeFileSync(live, readFileSync(path.join(dir, `${name}.ci.yml`)));
    const code = run();
    const got = code === 0 ? "accept" : "reject";
    ran += 1;
    const ok = got === verdict;
    if (!ok) wrong += 1;
    lines.push(`${ok ? "  ok  " : "  ✗   "}${name} — expected ${verdict}, got ${got} (exit ${code}) — ${why}`);
  }
} finally {
  copyFileSync(held, live);
  unlinkSync(held);
}

console.log(lines.join("\n"));
if (ran !== declared) refuse(`ran ${ran} control(s) of ${declared}`);
if (wrong > 0) { console.error(`${wrong} control(s) returned the wrong verdict`); process.exit(1); }
console.log(`check:ci-command-integrity-controls ok — ${ran} control(s): ${rejects} distinct fault condition(s) the gate must reject, and ${ran - rejects} legitimate state(s) it must accept. The accepted ones are not faults; they exist so a gate cannot pass by rejecting everything. The working ci.yml was restored.`);
