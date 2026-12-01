/**
 * controls.mjs — production negative controls for the discovery engine and its harness.
 *
 *   node scripts/create-discovery/test/controls.mjs [--evidence <dir>]
 *
 * An assertion that has never failed is an assumption. Each arm below copies the candidate into a DISPOSABLE
 * tree, applies exactly one mutation to committed source, runs the real gate, and requires it to go RED. An
 * arm that stays green is reported as a hole in the instrument, not as a pass.
 *
 * Three rules this follows, each of which has cost this project a wrong answer before:
 *
 *   SOURCE-BOUND. The disposable tree is built from the candidate's own files and every file is hashed, and
 *   the commit and tree the arms ran against are printed into the evidence. A control that cannot be tied to
 *   a commit proves nothing about that commit.
 *
 *   NO MUTATION IN THE CANDIDATE. The mutation happens only in the copy; the final step re-hashes the
 *   candidate's files and requires them unchanged, so a sabotage cannot be committed by accident.
 *
 *   DISTINCT FAILURE SETS. Different mutations must be caught by DIFFERENT assertions. Identical failure sets
 *   across different mutations mean the runner is broken, not that the gate is strong — so that is checked
 *   and reported as a defect.
 */
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { execFileSync, execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const i = process.argv.indexOf("--evidence");
const EVIDENCE = i > -1 ? process.argv[i + 1] : `${ROOT}.create-discovery-harness/evidence`;
mkdirSync(EVIDENCE, { recursive: true });

const git = (...a) => execFileSync("git", ["-C", ROOT, ...a], { encoding: "utf8" }).trim();
const COMMIT = git("rev-parse", "HEAD");
const TREE = git("rev-parse", "HEAD^{tree}");

/** Every file an arm depends on — source AND test AND the stylesheets the rendered arms measure. */
const walk = (rel) => {
  const abs = `${ROOT}${rel}`;
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs).flatMap((n) => walk(`${rel}/${n}`));
};
const DEPS = [
  ...walk("scripts/create-discovery"),
  // The adapter imports the repository's identifier-namespace registry, so an arm that does not carry it
  // fails at import and every mutation reports the same thing — which is what the identical-failure-set
  // check below caught the first time this file was run. A control that cannot distinguish its own arms
  // measures the runner, not the guards.
  ...walk("scripts/create-schema"),
  "packages/tokens/dist/web/globals.css",
  "packages/tokens/dist/web/globals.dark.css",
  "packages/tokens/dist/web/extras.css",
  "packages/tokens/dist/web/extras.dark.css",
  "packages/ui-angular/src/styles.css",
  // the canonical artifacts the preservation arm reads
  "components.manifest.json",
  "blocks.manifest.json",
  "block-parity.json",
  "discovery-index.json",
  "verification.json",
  "docs/business-capabilities.json",
].filter((p) => !p.includes("/.create-discovery-harness"));
const hashOf = (rel) => createHash("sha256").update(readFileSync(`${ROOT}${rel}`)).digest("hex");
const BEFORE = Object.fromEntries(DEPS.map((p) => [p, hashOf(p)]));

function disposable() {
  const dir = mkdtempSync(`${tmpdir()}/kx-discovery-control-`);
  for (const rel of DEPS) {
    mkdirSync(dirname(`${dir}/${rel}`), { recursive: true });
    copyFileSync(`${ROOT}${rel}`, `${dir}/${rel}`);
  }
  return dir;
}

/** Apply one textual mutation. Fails loudly when the anchor is absent: a no-op mutation is a false green. */
function mutate(dir, rel, from, to) {
  const p = `${dir}/${rel}`;
  const s = readFileSync(p, "utf8");
  if (!s.includes(from)) throw new Error(`mutation anchor not found in ${rel}: ${from.slice(0, 60)}`);
  writeFileSync(p, s.replace(from, to));
}

const run = (dir, script) =>
  new Promise((resolve) => {
    execFile(process.execPath, script, { cwd: dir, timeout: 300_000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ code: err?.code ?? 0, out: `${stdout}${stderr}` }),
    );
  });

const UNIT = ["--test", "scripts/create-discovery/test/run.mjs"];
const BROWSER = ["scripts/create-discovery/test/browser.mjs", "--evidence"];

/** Which named assertions failed, so two arms can be compared rather than both just "red". */
const unitFailures = (out) => [...out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1].trim()).sort();
const browserFailures = (out) => [...out.matchAll(/^FAIL {2}(.+?)(?: {2}—.*)?$/gm)].map((m) => m[1].trim()).sort();

const ARMS = [
  {
    id: "A1-facet-counts-over-the-corpus",
    gate: "unit",
    why: "The /components defect: a chip's number taken over the whole corpus instead of the current pool.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "const pool = matchAll(index, nq, { skipFacet: name });", "const pool = matchAll(index, { ...nq, tokens: [], facets: {}, evidenceRule: null });"),
  },
  {
    id: "A2-unknown-value-silently-dropped",
    gate: "unit",
    why: "An unknown facet value ignored instead of matching nothing — the view silently widens.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "    if (!good.length) {\n      // Every value was unknown. Dropping the facet would silently widen the result set, so it stands and matches nothing.\n      impossible = true;\n      continue;\n    }", "    if (!good.length) {\n      continue;\n    }"),
  },
  {
    id: "A3-pageType-approximated",
    gate: "unit",
    why: "A facet no canonical artifact defines, approximated from block category instead of refused.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", '  availability: { vocab: "availability", of: (e) => [e.availability] },', '  availability: { vocab: "availability", of: (e) => [e.availability] },\n  pageType: { vocab: "blockCategory", of: (e) => (e.category?.ns === "blockCategory" ? [e.category.id] : []) },'),
  },
  {
    id: "A4-proposal-given-platforms",
    gate: "unit",
    why: "A roadmap proposal dressed as installable by giving it the platforms its family would have.",
    apply: (d) => mutate(d, "scripts/create-discovery/corpus.mjs", "      platforms: [],\n      availability: \"proposed\",", "      platforms: [\"React\"],\n      availability: \"proposed\","),
  },
  {
    id: "A4b-recipe-offered-as-installable",
    gate: "unit",
    why: "The one recipe treated as an ordinary component, so a documented composition reads as an import.",
    apply: (d) => mutate(d, "scripts/create-discovery/corpus.mjs", '      installable: c.kind !== "recipe",', "      installable: true,"),
  },
  {
    id: "A5-ranking-falls-back-to-corpus-order",
    gate: "unit",
    why: "Tie-break by insertion order rather than by key: the same query returns a different order per corpus.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "  (a.entry.entity.key < b.entry.entity.key ? -1 : a.entry.entity.key > b.entry.entity.key ? 1 : 0);", "  0;"),
  },
  {
    id: "A6-duplicate-guard-removed",
    gate: "unit",
    why: "The duplicate-key guard removed: the same entry can be returned twice.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "    if (seen.has(entity.key)) throw new Error(`duplicate entity key: ${entity.key}`);", "    if (false) throw new Error(`duplicate entity key: ${entity.key}`);"),
  },
  {
    id: "A7-catalogue-entry-dropped",
    gate: "unit",
    why: "One catalogue entry quietly lost by the adapter — the shape of a preservation failure.",
    apply: (d) => mutate(d, "scripts/create-discovery/corpus.mjs", "  for (const [slug, c] of Object.entries(cm.components)) {", "  for (const [slug, c] of Object.entries(cm.components)) {\n    if (slug === \"button\") continue;"),
  },
  {
    id: "A8-relaxation-that-recovers-nothing",
    gate: "unit",
    why: "A zero-result recovery offered for a constraint whose removal still returns nothing.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "    if (n > 0) out.push({ drop: name, values: nq.facets[name], would: n });", "    out.push({ drop: name, values: nq.facets[name], would: n });"),
  },
  {
    id: "B1-results-column-cannot-wrap",
    gate: "browser",
    why: "The load-bearing half of the 200%-text fix removed (attributed by mutation, see harness.css): the results column can no longer wrap.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/harness.css", ".results, .result { overflow-wrap: anywhere; }", "/* mutation: wrapping removed */"),
  },
  {
    id: "B1b-200-percent-text-defect-in-full",
    gate: "browser",
    why: "Both guards removed, which restores the original 94px of sideways scroll exactly.",
    apply: (d) => {
      mutate(d, "scripts/create-discovery/harness/harness.css", ".results, .result { overflow-wrap: anywhere; }", "/* mutation: wrapping removed */");
      mutate(d, "scripts/create-discovery/harness/harness.css", ".results > *, .result-list > li, .result > *, .result .kx-card-content, .result .kx-card-header { min-width: 0; }", "/* mutation: min-width chain removed */");
    },
  },
  {
    id: "B2-zero-count-chips-left-clickable",
    gate: "browser",
    why: "A chip that can only produce an empty view left enabled.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/app.mjs", "      box.disabled = option.count === 0 && !box.checked;", "      box.disabled = false;"),
  },
  {
    id: "B3-component-class-on-a-native-input",
    gate: "browser",
    why: "The native facet input dressed in the component's own class, so it looks like a component it is not.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/app.mjs", 'box.className = "chip-box";', 'box.className = "kx-checkbox chip-box";'),
  },
];

/* ------------------------------------------------------------------------------------------ baseline first */
console.log(`candidate commit ${COMMIT}\ncandidate tree   ${TREE}\nnode ${process.version}\n`);
const baseDir = disposable();
const baseUnit = await run(baseDir, UNIT);
const baseBrowser = await run(baseDir, [...BROWSER, `${baseDir}/evidence`]);
const baseUnitFail = unitFailures(baseUnit.out);
const baseBrowserFail = browserFailures(baseBrowser.out);
console.log(`baseline  unit exit ${baseUnit.code} (${baseUnitFail.length} failing)   browser exit ${baseBrowser.code} (${baseBrowserFail.length} failing)`);
let holes = baseUnit.code !== 0 || baseBrowser.code !== 0 ? 1 : 0;
if (holes) console.log("DEFECT: the unmutated copy does not pass — no arm below means anything until that is fixed.");
rmSync(baseDir, { recursive: true, force: true });

/* --------------------------------------------------------------------------------------------------- arms */
const report = [];
for (const arm of ARMS) {
  const dir = disposable();
  let detail;
  try {
    arm.apply(dir);
    const gate = arm.gate === "unit" ? await run(dir, UNIT) : await run(dir, [...BROWSER, `${dir}/evidence`]);
    const failures = arm.gate === "unit" ? unitFailures(gate.out) : browserFailures(gate.out);
    const red = gate.code !== 0 && failures.length > 0;
    detail = { ...arm, apply: undefined, exit: gate.code, caughtBy: failures, red };
    if (!red) holes++;
    console.log(`${red ? "CAUGHT  " : "HOLE    "} ${arm.id}  (${arm.gate}, exit ${gate.code})`);
    for (const f of failures) console.log(`           ↳ ${f}`);
  } catch (e) {
    holes++;
    detail = { ...arm, apply: undefined, exit: null, caughtBy: [], red: false, error: String(e.message) };
    console.log(`HOLE     ${arm.id}  — ${e.message}`);
  }
  report.push(detail);
  rmSync(dir, { recursive: true, force: true });
}

/* ------------------------------------------------- identical failure sets mean the runner, not the guards */
const sets = new Map();
for (const r of report.filter((x) => x.red)) {
  const key = `${r.gate}|${r.caughtBy.join("||")}`;
  sets.set(key, [...(sets.get(key) ?? []), r.id]);
}
const collisions = [...sets.entries()].filter(([, ids]) => ids.length > 1);
for (const [key, ids] of collisions) console.log(`\nNOTE: identical failure set for ${ids.join(", ")} — ${key.split("|")[1] || "(none)"}`);

/* -------------------------------------------------- the candidate must contain none of the mutations */
const after = Object.fromEntries(DEPS.map((p) => [p, hashOf(p)]));
const changed = DEPS.filter((p) => BEFORE[p] !== after[p]);
console.log(`\ncandidate files re-hashed: ${DEPS.length} checked, ${changed.length} changed${changed.length ? ` — ${changed.join(", ")}` : " (no mutation reached the candidate)"}`);
if (changed.length) holes++;

writeFileSync(
  `${EVIDENCE}/negative-controls.json`,
  JSON.stringify(
    {
      commit: COMMIT,
      tree: TREE,
      node: process.version,
      baseline: { unitExit: baseUnit.code, browserExit: baseBrowser.code, unitFailures: baseUnitFail, browserFailures: baseBrowserFail },
      arms: report,
      identicalFailureSets: collisions.map(([key, ids]) => ({ ids, failures: key.split("|")[1].split("||").filter(Boolean) })),
      fileHashes: after,
      candidateUnchanged: changed.length === 0,
      holes,
    },
    null,
    2,
  ) + "\n",
);
console.log(`\n${report.filter((r) => r.red).length}/${ARMS.length} mutations caught; ${holes} hole(s). evidence: ${EVIDENCE}/negative-controls.json`);
process.exit(holes ? 1 : 0);
