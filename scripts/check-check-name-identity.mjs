#!/usr/bin/env node
/**
 * check-check-name-identity.mjs — the hosted check-name identity gate.
 *
 *   node scripts/check-check-name-identity.mjs                   run every check
 *   node scripts/check-check-name-identity.mjs --negative=<id>   require one check to fail
 *   node scripts/check-check-name-identity.mjs --list-negatives
 *   node scripts/check-check-name-identity.mjs --inventory       print the emitted-name inventory
 *
 * The defect it exists for: branch protection selects a required status check **by name**, and a
 * check run's name is the job's `name:` or, when that is absent, the job key — with a matrix job
 * adding a parenthesised suffix built from the leg's values. Four jobs in this repository
 * independently chose the key `build` (ci.yml and the three native workflows) and four chose
 * `publish`. A required context `build` is therefore satisfiable by a job that is not the primary
 * CI, and no required-check list can express which of the four is meant.
 *
 * Two further hazards the same measurement found:
 *
 *   - GitHub caps a check name at 100 characters and the API returns the TRUNCATED string, so two
 *     long names sharing a prefix become one identity. native-swiftui's `semantics-negative-controls`
 *     is a matrix declared with `include:` only and five fields per entry, so GitHub builds the name
 *     from all five: 257, 239 and 227 characters, all three truncated.
 *   - A matrix suffix does not disambiguate when two workflows share control ids. Three of the
 *     native `consumer-negative-controls` legs collide as full strings.
 *
 * What this gate does NOT own: whether a required context is REPORTED at all. A path-filtered or
 * branch-filtered workflow simply does not run, and an unreported required context reads as pending,
 * not failed. That is a trigger property, not a naming one, and it is recorded in
 * HOSTED-CI-ADMISSION.md rather than enforced here.
 *
 * Every check is named, and the name is what a negative control breaks.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOWS = join(ROOT, ".github", "workflows");

/** GitHub truncates a displayed check name at this many characters. */
const NAME_CAP = 100;

/**
 * Names that branch protection may already require. Each must keep having an emitter, so that no
 * rename can turn a required context into one that is never reported. The required-check list is
 * NOT readable with a non-admin credential (`GET /branches/main/protection` answers 403), so this
 * gate protects every candidate rather than resolving which one is in force — the safe behaviour
 * under the worst assumption about a list it cannot see.
 */
const PROTECTED_CONTEXTS = ["build", "publish", "axe"];

/** The checks, in the order they run. A negative control names one of these ids. */
const CHECKS = ["unique-check-names", "names-within-cap", "protected-context-is-emitted"];

const NEGATIVES = {
  "duplicate-name": {
    check: "unique-check-names",
    why: "two jobs emit the same check name, so a required context is ambiguous",
  },
  "name-over-cap": {
    check: "names-within-cap",
    why: "a name longer than the cap is truncated by GitHub, so its identity is decided by a prefix",
  },
  "protected-context-dropped": {
    check: "protected-context-is-emitted",
    why: "a context protection may require is emitted by no job at all, which reads as pending for ever",
  },
};

function fail(check, message) {
  throw Object.assign(new Error(message), { check });
}

/**
 * Expand a job matrix the way GitHub does: the cartesian product of the list-valued axes, minus
 * every combination a matching `exclude` removes, then each `include` entry merged into every
 * PRODUCT arm it is compatible with. An include that merges into nothing becomes an arm of its own
 * — so an include-only matrix yields one arm per entry, and an include never merges into an arm
 * another include created. (Merging into include-made arms collapses native-swiftui's three legs
 * into one and undercounts this repository's name universe as 52 instead of 54.)
 */
export function expandMatrix(matrix) {
  if (!matrix || typeof matrix !== "object") return null;
  const axes = {};
  for (const [key, value] of Object.entries(matrix)) {
    if (key === "include" || key === "exclude") continue;
    axes[key] = Array.isArray(value) ? value : [value];
  }
  let product = Object.keys(axes).length ? [{}] : [];
  for (const [key, values] of Object.entries(axes)) {
    const next = [];
    for (const arm of product) for (const value of values) next.push({ ...arm, [key]: value });
    product = next;
  }
  const excludes = Array.isArray(matrix.exclude) ? matrix.exclude : [];
  product = product.filter(
    (arm) => !excludes.some((ex) => Object.entries(ex).every(([k, v]) => String(arm[k]) === String(v))),
  );
  const extra = [];
  for (const inc of Array.isArray(matrix.include) ? matrix.include : []) {
    let merged = false;
    for (const arm of product) {
      const compatible = Object.entries(inc).every(([k, v]) => !(k in axes) || String(arm[k]) === String(v));
      if (compatible) {
        Object.assign(arm, inc);
        merged = true;
      }
    }
    if (!merged) extra.push({ ...inc });
  }
  return product.concat(extra);
}

/**
 * Substitute `${{ matrix.<key> }}` in a declared job name with the leg's value, so a name that is
 * written once but emitted per leg is compared as the strings GitHub will actually publish. An
 * expression this gate cannot resolve is left in place and will fail `names-within-cap` or read as
 * a literal — it is never silently dropped from the comparison.
 */
function resolveMatrix(name, arm) {
  return name.replace(/\$\{\{\s*matrix\.([A-Za-z0-9_-]+)\s*\}\}/g, (whole, key) =>
    key in arm ? String(arm[key]) : whole,
  );
}

/** The check names a workflow set emits, one row per emission. */
export function inventory(dir) {
  const rows = [];
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const doc = yaml.load(readFileSync(join(dir, file), "utf8"));
    // `on:` is the YAML 1.1 boolean `true` once parsed.
    const triggers = doc?.on ?? doc?.true ?? {};
    for (const [jobId, job] of Object.entries(doc?.jobs ?? {})) {
      const declared = job?.name ?? null;
      const base = declared ?? jobId;
      const arms = expandMatrix(job?.strategy?.matrix);
      if (arms && arms.length) {
        for (const arm of arms) {
          // An explicit `name:` that interpolates the matrix resolves to one name per leg; a job
          // with no `name:` gets GitHub's parenthesised suffix built from every value in the leg.
          const name = declared === null ? `${base} (${Object.values(arm).map(String).join(", ")})` : resolveMatrix(base, arm);
          rows.push({ file, jobId, declared, name, triggers });
        }
      } else {
        rows.push({ file, jobId, declared, name: resolveMatrix(base, {}), triggers });
      }
    }
  }
  return rows;
}

/** What GitHub stores and the API returns for a name. */
const displayed = (name) => (name.length > NAME_CAP ? `${name.slice(0, NAME_CAP - 3)}...` : name);

function run(rows) {
  // unique-check-names — compared in the DISPLAYED form, because truncation is what decides identity.
  const groups = new Map();
  for (const row of rows) {
    const key = displayed(row.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(`${row.file}:${row.jobId}`);
  }
  const duplicates = [...groups.entries()].filter(([, emitters]) => new Set(emitters).size > 1 || emitters.length > 1);
  if (duplicates.length) {
    fail(
      "unique-check-names",
      `${duplicates.length} check name(s) are emitted by more than one job:\n` +
        duplicates.map(([name, e]) => `  ${e.length}x ${JSON.stringify(name)} <- ${[...new Set(e)].join(", ")}`).join("\n"),
    );
  }

  // names-within-cap — so no identity is decided by a prefix.
  const over = rows.filter((row) => row.name.length > NAME_CAP);
  if (over.length) {
    fail(
      "names-within-cap",
      `${over.length} check name(s) exceed the ${NAME_CAP}-character cap GitHub truncates at:\n` +
        over.map((r) => `  ${r.name.length} chars from ${r.file}:${r.jobId}`).join("\n"),
    );
  }

  // protected-context-is-emitted — the hazard renaming creates, rather than the one it fixes. An
  // unreported required context is held PENDING, not failed, so a branch blocks with no red check to
  // explain it. Asserting that each protected name still has an emitter is NOT subsumed by
  // unique-check-names: a name emitted twice is a duplicate, but a name emitted zero times is
  // invisible to a uniqueness rule. (A first draft of this check asserted a SINGLE emitter instead,
  // which no mutation could ever reach on its own — two emitters of one string is a duplicate by
  // definition — so it was vacuous and its control fired the wrong check.)
  const missing = PROTECTED_CONTEXTS.filter(
    (context) => !rows.some((r) => displayed(r.name) === context),
  );
  if (missing.length) {
    fail(
      "protected-context-is-emitted",
      `${missing.length} context(s) protection may require are emitted by no job:\n` +
        missing.map((c) => `  ${JSON.stringify(c)}`).join("\n"),
    );
  }
}

/** The mutation a negative control injects, applied to the inventory rather than to a file. */
function mutate(rows, id) {
  const copy = rows.map((r) => ({ ...r }));
  if (id === "duplicate-name") {
    const target = copy.find((r) => r.file === "a11y-site.yml");
    const other = copy.find((r) => r.file === "a11y-browser.yml" && r.jobId !== target?.jobId);
    if (!target || !other) fail("harness", "duplicate-name arm found no pair to collide");
    target.name = other.name; // restore the collision this gate exists for
    return copy;
  }
  if (id === "name-over-cap") {
    const target = copy.find((r) => r.file === "native-swiftui.yml");
    if (!target) fail("harness", "name-over-cap arm found no target");
    target.name = `${target.name} ${"x".repeat(NAME_CAP)}`;
    return copy;
  }
  if (id === "protected-context-dropped") {
    const before = copy.length;
    const remaining = copy.filter((r) => displayed(r.name) !== PROTECTED_CONTEXTS[0]);
    if (remaining.length === before) fail("harness", `protected-context-dropped arm removed nothing`);
    return remaining; // the renaming hazard: the legacy required string stops being emitted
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

let rows;
try {
  rows = inventory(WORKFLOWS);
} catch (error) {
  // A workflow that will not parse is a could-not-run, not a violation. Exit on a code of its own
  // so a parse fault is never read as a passing or a failing gate.
  console.error(`DID-NOT-RUN check:check-name-identity — ${error.message}`);
  process.exit(3);
}

if (args.includes("--inventory")) {
  console.log(JSON.stringify({ emitted: rows.length, rows: rows.map((r) => ({ file: r.file, jobId: r.jobId, declared: r.declared, name: r.name, displayed: displayed(r.name) })) }, null, 2));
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
    run(mutate(rows, negative));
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
  run(rows);
} catch (error) {
  console.error(`check:check-name-identity — ${error.check}\n${error.message}`);
  process.exit(1);
}
console.log(`ok — ${rows.length} emitted check names across ${new Set(rows.map((r) => r.file)).size} workflows, ${CHECKS.length} checks, none duplicated`);
