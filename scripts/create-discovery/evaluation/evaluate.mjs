/**
 * evaluate.mjs — run the frozen query set and assign each query a verdict.
 *
 * The query set, the pinned answers and the verdict rule live in `queries.json` and `CRITERIA.md`,
 * committed before any purpose vocabulary existed. This runner reads them; it never edits them.
 *
 *   node scripts/create-discovery/evaluation/evaluate.mjs            # human-readable
 *   node scripts/create-discovery/evaluation/evaluate.mjs --json     # machine-readable
 *   node scripts/create-discovery/evaluation/evaluate.mjs --label X  # names the run in its output
 *
 * A verdict is computed, never typed in. `answered` requires every `mustInclude` key in the result
 * set AND a top result drawn from either list; `partial` is some-but-not-all; `empty` is no results
 * at all, and also a result set in which nothing is installable, because a product team cannot build
 * with a proposal.
 */
import { readFileSync } from "node:fs";
import { buildCorpus } from "../corpus.mjs";
import { indexCorpus, search } from "../engine.mjs";
import { withPurpose } from "../vocabulary/normalise.mjs";
import { loadPurposeVocabulary } from "../vocabulary/load.mjs";

const SPEC = JSON.parse(readFileSync(new URL("./queries.json", import.meta.url), "utf8"));

export function verdictFor(intent, lang, result) {
  const keys = result.results.map((r) => r.key);
  const must = intent.mustInclude;
  const may = intent.mayInclude ?? [];
  const found = must.filter((k) => keys.includes(k));
  const missing = must.filter((k) => !keys.includes(k));
  const top = keys[0] ?? null;
  const anyInstallable = result.results.some((r) => r.installable === true);

  let verdict;
  if (!keys.length) verdict = "empty";
  else if (!anyInstallable) verdict = "empty"; // proposals only — nothing to build with
  else if (!found.length) verdict = "wrong";
  else if (missing.length || !(must.includes(top) || may.includes(top))) verdict = "partial";
  else verdict = "answered";

  return { id: intent.id, lang, app: intent.app, query: intent[lang], verdict, total: result.total, top, found, missing,
    unmatchedTokens: result.results[0]?.unmatchedTokens ?? [] };
}

/**
 * `vocabulary: false` runs the same frozen queries against a corpus with NO purpose layer. That arm is
 * how the vocabulary's contribution is attributed rather than asserted — it is the baseline, re-measured
 * on demand, and it is one of the negative controls.
 */
export function runEvaluation({ vocabulary = true, mode = undefined, corpus = vocabulary ? withPurpose(buildCorpus(), loadPurposeVocabulary()) : buildCorpus() } = {}) {
  const index = indexCorpus(corpus);
  const rows = [];
  for (const intent of SPEC.intents) {
    for (const lang of ["en", "ar"]) {
      const result = search(corpus, { q: intent[lang], limit: 20, ...(mode ? { mode } : {}) }, index);
      rows.push(verdictFor(intent, lang, result));
    }
  }
  const tally = (lang) => {
    const subset = lang ? rows.filter((r) => r.lang === lang) : rows;
    const t = { answered: 0, partial: 0, empty: 0, wrong: 0 };
    for (const r of subset) t[r.verdict] += 1;
    return t;
  };
  const overall = tally();
  const pass = {
    answeredAtLeast40: overall.answered >= 40,
    noEmpty: overall.empty === 0,
    noWrong: overall.wrong === 0,
    parityWithin2: Math.abs(tally("en").answered - tally("ar").answered) <= 2,
  };
  return { mode: mode ?? "strict", vocabulary, rows, overall, en: tally("en"), ar: tally("ar"), pass,
    passes: Object.values(pass).every(Boolean), provenance: corpus.provenance, base: SPEC.base };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const label = process.argv.includes("--label") ? process.argv[process.argv.indexOf("--label") + 1] : "run";
  const mode = process.argv.includes("--mode") ? process.argv[process.argv.indexOf("--mode") + 1] : undefined;
  const vocabulary = !process.argv.includes("--no-vocabulary");
  const out = { label, ...runEvaluation({ mode, vocabulary }) };
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(out, null, 2));
  } else {
    console.log(`# ${label} (mode: ${out.mode}, vocabulary: ${out.vocabulary})`);
    for (const r of out.rows) {
      const miss = r.missing.length ? `  missing: ${r.missing.join(", ")}` : "";
      console.log(`${r.verdict.padEnd(8)} ${r.id}/${r.lang}  total=${String(r.total).padEnd(4)} top=${r.top ?? "-"}${miss}`);
    }
    console.log(`\nen ${JSON.stringify(out.en)}\nar ${JSON.stringify(out.ar)}\nall ${JSON.stringify(out.overall)}`);
    console.log(`pass rule: ${JSON.stringify(out.pass)}  =>  ${out.passes ? "PASS" : "FAIL"}`);
  }
}
