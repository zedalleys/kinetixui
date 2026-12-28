#!/usr/bin/env node
/**
 * check-ci-admission-contract.mjs — the CI admission contract gate.
 *
 *   node scripts/check-ci-admission-contract.mjs                   run every check
 *   node scripts/check-ci-admission-contract.mjs --negative=<id>   require one check to fail
 *   node scripts/check-ci-admission-contract.mjs --list-negatives
 *   node scripts/check-ci-admission-contract.mjs --contract        print the measured contract
 *
 * check-check-name-identity.mjs asks whether two jobs answer to one check NAME. This gate asks the
 * next question: whether the job that answers to a required name is the RIGHT job, and whether it
 * is reported at all. Those are trigger and attribution properties, and the naming gate's own
 * header says it does not own them.
 *
 * Both halves of the defect are observed on live pull requests into `main`, not projected:
 *
 *   #449  three green check runs named `build`, all three from the native workflows, and NO ci.yml
 *         run at the head. A required `build` reads green while the primary gate never ran.
 *   #482  no `build` emitter at the head at all, so a required context sits PENDING, not failed —
 *   #570  a branch blocked with no red check to explain it.
 *
 * The mechanism is in the trigger blocks. `ci.yml` filters `pull_request` to `branches: [main]`;
 * the three native workflows filter by `paths:` with NO `branches:` at all, and each names its job
 * `build`. So on a pull request the native jobs can report a required name where the primary cannot.
 *
 * WHAT THIS GATE CANNOT SEE. It reads workflow files. It cannot read the required-check list
 * (`GET /branches/main/protection` answers 403 to a non-admin credential, re-measured 2026-12-24),
 * and it cannot see a pull request's base, its head or which runs exist at that head. Those are
 * live facts; `scripts/ci-admission-report.mjs` reads them over the API and is a report, not a gate.
 * Nothing here should be cited as evidence about a particular pull request.
 *
 * TWO CHECKS HAVE NO SUBJECT IN THIS REPOSITORY TODAY, and say so rather than implying coverage:
 * `path-globstar-crosses-directories` and `branch-filter-is-expressible` both pass vacuously at
 * `7087e991` because no workflow uses a bare trailing `*` segment and none uses `branches-ignore`
 * or a negated pattern. They are preventive. Their negative controls are what shows they can fail.
 *
 * Every check is named, and the name is what a negative control breaks.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOWS = join(ROOT, ".github", "workflows");

/**
 * Which workflow file is allowed to emit each context branch protection may require. A context
 * emitted by any OTHER file is the masquerade: the name is satisfied, the gate behind it is not.
 * The required list is unreadable, so every plausible context is protected rather than only the
 * one believed to be in force.
 */
const DESIGNATED = { build: "ci.yml", publish: "release.yml", axe: "a11y-browser.yml" };

/** The workflow whose check a pull request into `main` must always report. */
const PRIMARY = "ci.yml";

/** Events whose filters decide whether a check is reported for a change. */
const FILTERED_EVENTS = ["pull_request", "push"];

const CHECKS = [
  "protected-context-designated-emitter",
  "primary-reports-on-every-pull-request",
  "workflow-tests-its-own-changes",
  "path-globstar-crosses-directories",
  "branch-filter-is-expressible",
];

const NEGATIVES = {
  "context-from-wrong-workflow": {
    check: "protected-context-designated-emitter",
    why: "an unrelated workflow emits a required context, so a green name does not mean the primary gate ran (#449)",
  },
  "primary-gains-a-paths-filter": {
    check: "primary-reports-on-every-pull-request",
    why: "the primary workflow stops reporting for some changes, so a required context is held pending for ever (#482, #570)",
  },
  "workflow-stops-testing-itself": {
    check: "workflow-tests-its-own-changes",
    why: "a path-filtered workflow no longer runs when its own file changes, so a trigger edit is never executed",
  },
  "globstar-narrowed-to-one-level": {
    check: "path-globstar-crosses-directories",
    why: "a trailing `*` matches only direct children, so a nested change silently reports nothing",
  },
  "branch-exclusion-matches-nothing": {
    check: "branch-filter-is-expressible",
    why: "a negated branch pattern with no positive pattern before it excludes from an empty set, so the filter is inert",
  },
};

function fail(check, message) {
  throw Object.assign(new Error(message), { check });
}

/** The workflow set, parsed, with `on:` recovered from YAML 1.1's boolean `true`. */
export function readWorkflows(dir) {
  const files = {};
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const doc = yaml.load(readFileSync(join(dir, file), "utf8"));
    files[file] = { doc, triggers: doc?.on ?? doc?.true ?? {} };
  }
  return files;
}

/** Normalise one event's filter block; a bare `on: pull_request` has no filters at all. */
function filters(triggers, event) {
  const cfg = triggers?.[event];
  if (cfg === undefined) return null;
  if (cfg === null || typeof cfg !== "object") return {};
  const asList = (v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]);
  return {
    branches: asList(cfg.branches),
    branchesIgnore: asList(cfg["branches-ignore"]),
    paths: asList(cfg.paths),
    pathsIgnore: asList(cfg["paths-ignore"]),
  };
}

/**
 * Every check name a workflow set emits, attributed to its file. The expansion rules are the naming
 * gate's; this gate needs only the file a name comes from, so it keeps the reading deliberately
 * simple and does NOT re-derive matrix legs — a matrix leg's name carries its job's base name as a
 * prefix, and a protected context is a bare string, so a leg can never equal one.
 */
export function emitters(files) {
  const rows = [];
  for (const [file, { doc }] of Object.entries(files)) {
    for (const [jobId, job] of Object.entries(doc?.jobs ?? {})) {
      const hasMatrix = Boolean(job?.strategy?.matrix);
      rows.push({ file, jobId, name: job?.name ?? jobId, hasMatrix });
    }
  }
  return rows;
}

function run(files) {
  const rows = emitters(files);

  // 1. protected-context-designated-emitter — the masquerade. A name emitted by the wrong file is
  // invisible to a uniqueness rule once it is the ONLY emitter, which is exactly the state that
  // deleting the primary job and restoring a native job's key produces.
  const wrong = [];
  for (const [context, file] of Object.entries(DESIGNATED)) {
    for (const row of rows) {
      if (row.hasMatrix) continue;
      if (row.name === context && row.file !== file) {
        wrong.push(`${JSON.stringify(context)} is emitted by ${row.file}:${row.jobId}, designated ${file}`);
      }
    }
  }
  if (wrong.length) {
    fail(
      "protected-context-designated-emitter",
      `${wrong.length} required context(s) are emitted by a workflow that is not their designated one:\n` +
        wrong.map((w) => `  ${w}`).join("\n"),
    );
  }

  // 2. primary-reports-on-every-pull-request — an unreported required context is PENDING, not
  // failed. A `paths:` filter on the primary workflow is how that happens silently.
  const primary = files[PRIMARY];
  if (!primary) fail("primary-reports-on-every-pull-request", `the primary workflow ${PRIMARY} is absent`);
  const pr = filters(primary.triggers, "pull_request");
  if (!pr) fail("primary-reports-on-every-pull-request", `${PRIMARY} declares no pull_request trigger`);
  if (pr.paths || pr.pathsIgnore) {
    fail(
      "primary-reports-on-every-pull-request",
      `${PRIMARY} filters pull_request by path (${(pr.paths ?? pr.pathsIgnore).length} pattern(s)), so a required ` +
        `context it emits is not reported for every change and reads as pending rather than failed`,
    );
  }

  // 3. workflow-tests-its-own-changes — a path-filtered workflow that omits its own file is never
  // executed by a change to itself, so a trigger or step edit lands untested. Measured at
  // 7087e991: native-swiftui.yml is the one workflow in the set that omits itself, on BOTH events.
  const untested = [];
  for (const [file, { triggers }] of Object.entries(files)) {
    for (const event of FILTERED_EVENTS) {
      const f = filters(triggers, event);
      if (!f || !f.paths) continue; // no path filter means every change reaches it
      const self = `.github/workflows/${file}`;
      const covered = f.paths.some((p) => p === self || p === ".github/workflows/**" || p === ".github/**");
      if (!covered) untested.push(`${file} (${event}) filters by path but does not list ${self}`);
    }
  }
  if (untested.length) {
    fail(
      "workflow-tests-its-own-changes",
      `${untested.length} path-filtered trigger(s) are not executed by a change to their own workflow:\n` +
        untested.map((u) => `  ${u}`).join("\n"),
    );
  }

  // 4. path-globstar-crosses-directories — PREVENTIVE, no subject at 7087e991. In a GitHub path
  // filter `*` does not cross `/` and `**` does, so `packages/ui/*` matches `packages/ui/index.ts`
  // and NOT `packages/ui/src/index.ts`. A trailing bare `*` on a directory prefix is therefore a
  // filter that looks like a subtree and is not one.
  const narrow = [];
  for (const [file, { triggers }] of Object.entries(files)) {
    for (const event of FILTERED_EVENTS) {
      const f = filters(triggers, event);
      if (!f) continue;
      for (const pattern of [...(f.paths ?? []), ...(f.pathsIgnore ?? [])]) {
        const segments = String(pattern).split("/");
        const last = segments[segments.length - 1];
        if (segments.length > 1 && last === "*") {
          narrow.push(`${file} (${event}) pattern ${JSON.stringify(pattern)} matches direct children only; use **`);
        }
      }
    }
  }
  if (narrow.length) {
    fail(
      "path-globstar-crosses-directories",
      `${narrow.length} path pattern(s) end in a bare \`*\`, which does not cross a directory separator:\n` +
        narrow.map((n) => `  ${n}`).join("\n"),
    );
  }

  // 5. branch-filter-is-expressible — PREVENTIVE, no subject at 7087e991. GitHub rejects `branches`
  // and `branches-ignore` on the same event, and a negated pattern filters a set that the positive
  // patterns established, so a `!x` with nothing positive before it excludes from nothing.
  const inexpressible = [];
  for (const [file, { triggers }] of Object.entries(files)) {
    for (const event of FILTERED_EVENTS) {
      const f = filters(triggers, event);
      if (!f) continue;
      if (f.branches && f.branchesIgnore) {
        inexpressible.push(`${file} (${event}) declares both branches and branches-ignore, which GitHub rejects`);
      }
      for (const list of [f.branches, f.branchesIgnore]) {
        if (!list) continue;
        const firstPositive = list.findIndex((p) => !String(p).startsWith("!"));
        const firstNegative = list.findIndex((p) => String(p).startsWith("!"));
        if (firstNegative !== -1 && (firstPositive === -1 || firstNegative < firstPositive)) {
          inexpressible.push(
            `${file} (${event}) negates ${JSON.stringify(list[firstNegative])} with no positive pattern before it, so it excludes from an empty set`,
          );
        }
      }
    }
  }
  if (inexpressible.length) {
    fail(
      "branch-filter-is-expressible",
      `${inexpressible.length} branch filter(s) cannot express what they appear to:\n` +
        inexpressible.map((i) => `  ${i}`).join("\n"),
    );
  }
}

/**
 * The mutation a negative control injects, applied to the PARSED workflow set. Each one restores a
 * condition that has been observed or that the rule exists to prevent; none is ever committed.
 */
function mutate(files, id) {
  const copy = JSON.parse(JSON.stringify(files));
  if (id === "context-from-wrong-workflow") {
    // #449's condition: the primary job is gone and a native job answers to its name.
    delete copy[PRIMARY].doc.jobs.build;
    const native = copy["native-swiftui.yml"];
    const jobId = Object.keys(native.doc.jobs).find((k) => k === "build" || native.doc.jobs[k].name);
    if (!jobId) fail("harness", "context-from-wrong-workflow found no native job to rename");
    native.doc.jobs[jobId].name = "build";
    delete native.doc.jobs[jobId].strategy;
    return copy;
  }
  if (id === "primary-gains-a-paths-filter") {
    const triggers = copy[PRIMARY].doc.on ?? copy[PRIMARY].doc.true;
    if (!triggers?.pull_request) fail("harness", "primary-gains-a-paths-filter found no pull_request trigger");
    triggers.pull_request.paths = ["packages/**"];
    copy[PRIMARY].triggers = triggers;
    return copy;
  }
  if (id === "workflow-stops-testing-itself") {
    const target = Object.entries(copy).find(([file, { triggers }]) => {
      const f = filters(triggers, "pull_request");
      return f?.paths?.includes(`.github/workflows/${file}`);
    });
    if (!target) fail("harness", "workflow-stops-testing-itself found no workflow that lists itself");
    const [file, entry] = target;
    const triggers = entry.doc.on ?? entry.doc.true;
    triggers.pull_request.paths = triggers.pull_request.paths.filter((p) => p !== `.github/workflows/${file}`);
    entry.triggers = triggers;
    return copy;
  }
  if (id === "globstar-narrowed-to-one-level") {
    const target = Object.entries(copy).find(([, { triggers }]) => filters(triggers, "pull_request")?.paths?.some((p) => String(p).endsWith("/**")));
    if (!target) fail("harness", "globstar-narrowed-to-one-level found no `**` pattern to narrow");
    const triggers = target[1].doc.on ?? target[1].doc.true;
    triggers.pull_request.paths = triggers.pull_request.paths.map((p) => (String(p).endsWith("/**") ? String(p).slice(0, -1) : p));
    target[1].triggers = triggers;
    return copy;
  }
  if (id === "branch-exclusion-matches-nothing") {
    const triggers = copy[PRIMARY].doc.on ?? copy[PRIMARY].doc.true;
    triggers.pull_request.branches = ["!release"];
    copy[PRIMARY].triggers = triggers;
    return copy;
  }
  fail("harness", `unknown negative control ${JSON.stringify(id)}`);
}

const args = process.argv.slice(2);
const negative = args.find((a) => a.startsWith("--negative="))?.slice("--negative=".length);

if (args.includes("--list-negatives")) {
  // Every check needs a control of its own. Asserted here, not as a number in the workflow, so that
  // dropping one control fails by name and the CI loop stays free of a count that goes stale.
  const uncontrolled = CHECKS.filter((c) => !Object.values(NEGATIVES).some((m) => m.check === c));
  if (uncontrolled.length) {
    console.error(`no negative control for: ${uncontrolled.join(", ")}`);
    process.exit(1);
  }
  for (const [id, meta] of Object.entries(NEGATIVES)) console.log(`${id}\t${meta.check}\t${meta.why}`);
  process.exit(0);
}

let files;
try {
  files = readWorkflows(WORKFLOWS);
} catch (error) {
  // A could-not-run exits on a code of its own, so a parse fault is read as neither a pass nor a
  // violation. Note the narrower claim: this covers an unparseable workflow, NOT a missing
  // dependency — an absent `js-yaml` still exits 1 from the module loader, before any of this runs.
  console.error(`DID-NOT-RUN check:ci-admission-contract — ${error.message}`);
  process.exit(3);
}

if (args.includes("--contract")) {
  const rows = emitters(files);
  console.log(JSON.stringify({
    workflows: Object.keys(files).length,
    jobs: rows.length,
    designated: DESIGNATED,
    primary: PRIMARY,
    triggers: Object.fromEntries(Object.entries(files).map(([f, { triggers }]) => [f, Object.fromEntries(FILTERED_EVENTS.map((e) => [e, filters(triggers, e)]))])),
  }, null, 2));
  process.exit(0);
}

if (negative) {
  const meta = NEGATIVES[negative];
  if (!meta) {
    console.error(`unknown negative control ${JSON.stringify(negative)}; --list-negatives for the ids`);
    process.exit(2);
  }
  let caught = null;
  try {
    run(mutate(files, negative));
  } catch (error) {
    caught = error;
  }
  if (!caught) {
    console.error(`NEGATIVE CONTROL ${negative} DID NOT FIRE — ${meta.check} passed on ${meta.why}`);
    process.exit(1);
  }
  if (caught.check !== meta.check) {
    console.error(`NEGATIVE CONTROL ${negative} fired the WRONG check: expected ${meta.check}, got ${caught.check}`);
    process.exit(1);
  }
  // The line the CI loop counts. Exit status alone cannot tell a control that ran from a stub.
  console.log(`PASS: negative control ${negative}`);
  console.log(`ok — ${negative} fired ${meta.check}: ${String(caught.message).split("\n")[0]}`);
  process.exit(0);
}

try {
  run(files);
} catch (error) {
  console.error(`check:ci-admission-contract — ${error.check}\n${error.message}`);
  process.exit(1);
}
console.log(`ok — ${Object.keys(files).length} workflows, ${emitters(files).length} jobs, ${CHECKS.length} checks, admission contract holds`);
