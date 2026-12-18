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
  // The IoT React modules. `corpus.mjs` checks every export name the discovery index claims against a
  // real module here and throws when one is missing, so a tree without them throws at import — which
  // made `purpose.mjs` fail at FILE level for every arm and produced one identical failure set for
  // sixteen different mutations. Same shape as the `create-schema` omission above, found the same way.
  ...walk("packages/iot/src/react").filter((p) => p.endsWith(".tsx") && !p.includes(".test.") && !p.includes(".stories.")),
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

/** Both unit suites, one process each, their outputs concatenated. Exit is non-zero if either failed. */
async function runUnit(dir) {
  let code = 0;
  let out = "";
  for (const suite of UNIT_SUITES) {
    const r = await run(dir, suite);
    code = code || r.code;
    out += r.out;
  }
  return { code, out };
}

/** Same contract as `mutate`, anchored by a pattern. Throws when the pattern matches nothing. */
function mutateRe(dir, rel, re, to) {
  const p = `${dir}/${rel}`;
  const s = readFileSync(p, "utf8");
  if (!re.test(s)) throw new Error(`mutation pattern not found in ${rel}: ${re}`);
  writeFileSync(p, s.replace(re, to));
}

const run = (dir, script) =>
  new Promise((resolve) => {
    execFile(process.execPath, script, { cwd: dir, timeout: 300_000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ code: err?.code ?? 0, out: `${stdout}${stderr}` }),
    );
  });

/**
 * The two unit suites, run as SEPARATE processes.
 *
 * `node --test a.mjs b.mjs` reports each file as one top-level TAP test with its assertions nested, so
 * every failure in the second file came back as the single line "not ok 2 - .../purpose.mjs". Fifteen
 * different mutations then produced one identical failure set, which the identical-failure-set check
 * below reported — correctly — as a defect in this runner rather than strength in the gates. One file
 * per process puts the assertion names back at the top level, where the parser can tell the arms apart.
 */
const UNIT_SUITES = [
  ["--test", "scripts/create-discovery/test/run.mjs"],
  ["--test", "scripts/create-discovery/test/purpose.mjs"],
];
const BROWSER = ["scripts/create-discovery/test/browser.mjs", "--evidence"];

/** Which named assertions failed, so two arms can be compared rather than both just "red". */
const unitFailures = (out) => [...out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1].trim()).sort();
const browserFailures = (out) => [...out.matchAll(/^FAIL {2}(.+?)(?: {2}—.*)?$/gm)].map((m) => m[1].trim()).sort();

const ARMS = [
  {
    id: "A1-facet-counts-over-the-corpus",
    gate: "unit",
    why: "The /components defect: a chip's number taken over the whole corpus instead of the current pool.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "      return { ...option, count: matchAll(index, { ...nq, facets: { ...nq.facets, [name]: next } }).length };", "      return { ...option, count: matchAll(index, { ...nq, tokens: [], evidenceRule: null, facets: { [name]: [option.id] } }).length };"),
  },
  {
    // The count correction from #695's review. Reverting it restores the defect Codex found: a count that
    // models a REPLACING control while the checkbox appends, so with Commerce selected the Finance chip
    // promised 13 results and clicking it produced 32. Committed as an arm because a control that only
    // ever ran by hand is one nobody runs again.
    id: "A1b-facet-counts-model-a-replacing-control",
    gate: "unit",
    why: "Codex 4905635615: the pre-correction formula, which disagrees the moment the counted facet already holds a value.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "      const next = selected.includes(option.id)\n        ? selected.filter((v) => v !== option.id)\n        : [...selected, option.id];\n      return { ...option, count: matchAll(index, { ...nq, facets: { ...nq.facets, [name]: next } }).length };", "      const next = [option.id];\n      return { ...option, count: matchAll(index, nq, { skipFacet: name }).filter((h) => spec.of(h.entry.entity, index.corpus).includes(option.id)).length };"),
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
  /* ------------------------------------------------- M5.53: the purpose vocabulary and Arabic */
  {
    id: "C1-arabic-does-not-tokenise",
    gate: "unit",
    why: "The baseline defect restored: a tokeniser that keeps only [a-z0-9], so an Arabic query yields no tokens.",
    // Anchored by pattern, not by substring: the source holds `\uXXXX` as six literal characters, while
    // the same escape inside this file's string literal is the character itself, so a textual anchor
    // could never match and the arm would report a hole it had not earned.
    apply: (d) => mutateRe(d, "scripts/create-discovery/vocabulary/normalise.mjs", /\.split\(new RegExp\(`\[\^a-z0-9[^`]*`\)\)/, ".split(/[^a-z0-9]+/)"),
  },
  {
    id: "C2-unreadable-query-matches-everything",
    gate: "unit",
    why: "The guard removed: a non-empty query that tokenises to nothing goes back to matching the whole corpus.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", '    diagnostics.push({ code: "query-not-understood", q: String(query.q), mode });\n    impossible = true;', '    diagnostics.push({ code: "query-not-understood", q: String(query.q), mode });'),
  },
  {
    id: "C3-article-stripped-after-the-fold",
    gate: "unit",
    why: "The ordering inverted, which is the famous Arabic over-strip: ألوان becomes الوان, then وان.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/normalise.mjs", "    .map(stripArabicArticle) // before the fold: see stripArabicArticle\n    .map(foldArabic);", "    .map(foldArabic)\n    .map(stripArabicArticle);"),
  },
  {
    id: "C4-article-floor-raised",
    gate: "unit",
    why: "A four-letter floor instead of three, which loses الحقل → حقل while looking harmless.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/normalise.mjs", "  return stem.length >= 3 ? stem : token;", "  return stem.length >= 4 ? stem : token;"),
  },
  {
    id: "C5-vocabulary-emptied",
    gate: "unit",
    why: "The whole purpose layer removed: the frozen query set must stop passing its own rule.",
    apply: (d) => writeFileSync(`${d}/scripts/create-discovery/vocabulary/business-purpose.json`, JSON.stringify({ meta: { note: "emptied by control C5" }, entries: {} }, null, 2)),
  },
  {
    id: "C6-purpose-mode-requires-every-token",
    gate: "unit",
    why: "Purpose mode made as strict as strict mode, which is what returned 0 of 24 English queries at the baseline.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", '  const minCoverage = mode === "purpose" ? Math.max(1, Math.ceil(tokens.length / 2)) : tokens.length;', "  const minCoverage = tokens.length;"),
  },
  {
    id: "C7-purpose-mode-requires-one-token",
    gate: "unit",
    why: "The threshold dropped to a single token: precision collapses and a result set stops being an answer.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", '  const minCoverage = mode === "purpose" ? Math.max(1, Math.ceil(tokens.length / 2)) : tokens.length;', '  const minCoverage = mode === "purpose" ? 1 : tokens.length;'),
  },
  {
    id: "C8-unmatched-words-hidden",
    gate: "unit",
    why: "The loosening concealed: a half-matched result stops reporting the words it did not match.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "  if (matches.length < minCoverage) return { ok: false, score: 0, matches: [], unmatched };\n  return { ok: true, score, matches, unmatched };", "  if (matches.length < minCoverage) return { ok: false, score: 0, matches: [], unmatched: [] };\n  return { ok: true, score, matches, unmatched: [] };"),
  },
  {
    id: "C9-iot-entities-dropped",
    gate: "unit",
    why: "The 36 module exports removed, restoring the M5.52 state where the iot industry reaches nothing installable.",
    apply: (d) => mutate(d, "scripts/create-discovery/corpus.mjs", "  for (const [name, domains] of [...iotByDomain].sort(([a], [b]) => (a < b ? -1 : 1))) {", "  for (const [name, domains] of []) {"),
  },
  {
    id: "C10-iot-name-with-no-module",
    gate: "unit",
    why: "An export named in the index with no module behind it must throw, not be silently skipped.",
    apply: (d) => {
      const p = `${d}/discovery-index.json`;
      const j = JSON.parse(readFileSync(p, "utf8"));
      j.domains.find((x) => x.id === "iot").iot.push("DeviceTeleporter");
      writeFileSync(p, JSON.stringify(j, null, 2));
    },
  },
  {
    id: "C11-iot-export-claims-integration",
    gate: "unit",
    why: "A package export dressed as an integrated catalogue entry, which is the count inflation this kind exists to avoid.",
    apply: (d) => mutate(d, "scripts/create-discovery/corpus.mjs", "      // Shipped inside a published package rather than integrated into the component catalogue.\n      integrated: false,", "      integrated: true,"),
  },
  {
    id: "C12-stale-vocabulary-key-tolerated",
    gate: "unit",
    why: "The orphan check downgraded to a warning, so a vocabulary can describe entries the catalogue no longer has.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/normalise.mjs", "  if (orphans.length) throw new Error(", "  if (false && orphans.length) throw new Error("),
  },
  {
    id: "C13-test-query-written-into-the-vocabulary",
    gate: "unit",
    why: "A frozen query string put back as a term — the contamination the criteria's rule 4 exists to catch.",
    apply: (d) => {
      const p = `${d}/scripts/create-discovery/vocabulary/business-purpose.json`;
      const j = JSON.parse(readFileSync(p, "utf8"));
      j.entries["iot:SpaceRollup"].en.terms.push("field zone overview");
      writeFileSync(p, JSON.stringify(j, null, 2));
    },
  },
  {
    id: "C14-harness-hides-the-unmatched-line",
    gate: "browser",
    why: "The rendered disclosure removed, so the page stops showing the reader how loose the search was.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/app.mjs", '      body.append(text("p", "unmatched", `Did not match: ${r.unmatchedTokens.join(", ")}`));', "      void r;"),
  },
  {
    id: "C16-module-export-claims-the-catalogue",
    gate: "browser",
    why: "An @kinetixui/iot export badged 'in the catalogue' — the inflation the separate kind exists to avoid, on the one surface a reader looks at.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/app.mjs", '            ? "in @kinetixui/iot"', '            ? "in the catalogue"'),
  },
  {
    id: "C15-harness-back-to-strict-mode",
    gate: "browser",
    why: "The harness returned to strict mode, where an Arabic or English purpose query renders nothing.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/app.mjs", '  const res = search(corpus, { q: state.q, facets: state.facets, mode: "purpose" }, index);', "  const res = search(corpus, { q: state.q, facets: state.facets }, index);"),
  },

  /* ---------------------------------------------------------------- M5.54: the two engine repairs */
  {
    id: "C17-plural-query-cannot-reach-its-singular",
    gate: "unit",
    why: "The singular fold removed, which is the defect itself: a reader typing `alerts` cannot reach the component titled `Alert`.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/normalise.mjs", '  if (token.endsWith("s")) push(token.slice(0, -1));', "  void push;"),
  },
  {
    id: "C18-arabic-sound-plural-not-folded",
    gate: "unit",
    why: "Only the Arabic half of the fold removed. An English plural still works, so an arm that caught both would be measuring the wrong thing.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/normalise.mjs", '  if (token.endsWith("\\u0627\\u062a")) push(token.slice(0, -2)); // Arabic sound plural -\u0101t', "  // arm C18"),
  },
  {
    id: "C19-folded-match-scored-as-exact",
    gate: "unit",
    why: "A folded match scored like an exact one, so a plural query outranks the reader who typed the name precisely — the guarantee rule 1 was committed with.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", 'const w = (WEIGHTS[f.field] ?? 1) * (attempt.kind === "exact" ? 2 : 1) * (covered ? FULL_TERM : 1);', 'const w = (WEIGHTS[f.field] ?? 1) * 2 * (covered ? FULL_TERM : 1);'),
  },
  {
    id: "C20-full-term-weight-removed",
    gate: "unit",
    why: "The full-term weight flattened to 1, which puts the device-specific entry back at the head of a generic audit query.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "const FULL_TERM = 1.5;", "const FULL_TERM = 1;"),
  },
  {
    id: "C21-full-term-bonus-given-to-single-words",
    gate: "unit",
    why: "The two-word floor dropped, so every single-word term takes the bonus and the rule stops being a rule.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", "return field.tokens.length >= 2 && field.tokens.every((t) => queryTokens.has(t));", "return field.tokens.every((t) => queryTokens.has(t));"),
  },
  {
    id: "C22-folded-attempt-matches-by-prefix",
    gate: "unit",
    why: "The folded attempt loosened to a prefix match, which compounds two loosenings: `acces` folds to `acce` and matches `accordion`. An earlier draft shipped this.",
    apply: (d) => mutate(d, "scripts/create-discovery/engine.mjs", '...singularCandidates(token).map((t) => ({ kind: "singular", test: (f, x) => f.tokens.includes(x), token: t })),', '...singularCandidates(token).map((t) => ({ kind: "singular", test: (f, x) => f.tokens.some((y) => y.startsWith(x)), token: t })),'),
  },
  {
    id: "C23-canonical-description-measurement-faked",
    gate: "unit",
    why: "The compatibility reader told to treat a composition description as a term list, which would make the canonical arm look like it carries recall it does not.",
    // Re-pointed in M5.55. The reader was refactored to understand the field-major shape the metadata
    // request asks for, which moved the line this arm mutated. The runner reported a HOLE rather than
    // a silent pass -- `mutate` throws when its anchor is absent -- so a no-op arm cannot read green.
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/check-canonical-compat.mjs", "      const terms = Array.isArray(termsRaw) ? termsRaw.filter((t) => typeof t === \"string\") : [];", "      const terms = Array.isArray(termsRaw) ? termsRaw.filter((t) => typeof t === \"string\") : String(purposeRaw ?? \"\").split(/\\s+/).filter(Boolean);"),
  },

  /* ------------------------------------------- M5.55: the three defects in the acceptance runner */
  {
    id: "C25-baseline-identity-from-the-filename",
    gate: "unit",
    why: "Baseline identity resolved from the candidate's FILENAME again. This is the defect that made four separately broken arms produce one identical failure set, with A1 reporting 'all 0 records present' and PASSING.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/check-canonical-compat.mjs", '  const baselined = Object.entries(base.records).filter(([, r]) => r.file === baselineFile);', '  const baselined = Object.entries(base.records).filter(([, r]) => r.file.endsWith(canonicalPath.split("/").pop()));'),
  },
  {
    id: "C26-vacuous-match-passes",
    gate: "unit",
    why: "The guard that fails a run whose baseline covers no record of the file under test is removed, so every per-record check passes over an empty set.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/check-canonical-compat.mjs", '    add("A0", false, `no baselined records for ${baselineFile}', '    add("A0", true, `no baselined records for ${baselineFile}'),
  },
  {
    id: "C27-field-major-shape-unreadable",
    gate: "unit",
    why: "The reader stops understanding the field-major shape the metadata request asks for, so a conforming delivery reads as carrying no text at all.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/check-canonical-compat.mjs", '        (r.purpose && typeof r.purpose === "object" ? r.purpose[lang] : lang === "en" ? r.purpose : undefined) ??', '        (undefined) ??'),
  },

  /* ---------------------------------------------------------- M5.54: the repairs in the browser */
  {
    id: "C24-harness-serves-a-stale-engine",
    gate: "browser",
    why: "The harness build stops copying the engine the suites import, so the page can pass on behaviour node no longer has. The two-instruments failure, as an arm.",
    apply: (d) => mutate(d, "scripts/create-discovery/harness/build.mjs", 'copyFileSync(`${ROOT}scripts/create-discovery/engine.mjs`, `${OUT}/engine.mjs`);', "// arm C24"),
  },
  {
    // The additive-gate correction from #695's review. Without the outside-bag hash, a candidate keeps
    // every top-level key, replaces `categoryDefinitions` with `{}`, flips React's published flag to
    // false — and the gate reports 13/13, exit 0. Committed as an arm so the blind spot cannot reopen.
    id: "C28-additive-gate-reads-key-names-only",
    gate: "unit",
    why: "Codex 4905635621: A4 comparing top-level key NAMES without the values behind them.",
    apply: (d) => mutate(d, "scripts/create-discovery/vocabulary/check-canonical-compat.mjs", "  add(\"A4\", sameTop === true && sameOuter === true, a4detail);", "  add(\"A4\", sameTop === true, a4detail);"),
  },
];

/* ------------------------------------------------------------------------------------------ baseline first */
console.log(`candidate commit ${COMMIT}\ncandidate tree   ${TREE}\nnode ${process.version}\n`);
const baseDir = disposable();
const baseUnit = await runUnit(baseDir);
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
    const gate = arm.gate === "unit" ? await runUnit(dir) : await run(dir, [...BROWSER, `${dir}/evidence`]);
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
