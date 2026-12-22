/**
 * purpose.mjs — assertions for the M5.53 additions: the business-purpose vocabulary, the Arabic
 * normalisation it needs, purpose-query matching, and IoT module exports as discoverable entities.
 *
 * The M5.52 suite in `run.mjs` is unchanged and still runs; it measures the engine these additions sit
 * on top of, and nothing here relaxes it.
 *
 *   node --test scripts/create-discovery/test/purpose.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { buildCorpus } from "../corpus.mjs";
import { indexCorpus, search, capabilityState } from "../engine.mjs";
import { contentTokens, foldArabic, purposeCoverage, singularCandidates, stripArabicArticle, tokenizeMultilingual, withPurpose } from "../vocabulary/normalise.mjs";
import { loadPurposeVocabulary } from "../vocabulary/load.mjs";
import { acceptance, acceptanceRecall, adaptCanonical, outsideBag } from "../vocabulary/check-canonical-compat.mjs";
import { runEvaluation } from "../evaluation/evaluate.mjs";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

const sha256 = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

const SPEC = JSON.parse(readFileSync(new URL("../evaluation/queries.json", import.meta.url), "utf8"));

const bare = buildCorpus();
const corpus = withPurpose(bare, loadPurposeVocabulary());
const index = indexCorpus(corpus);
const find = (res, key) => res.results.find((r) => r.key === key);

/* --------------------------------------------------------------------------------- Arabic normalisation */

test("Arabic marks and letter forms fold to one spelling", () => {
  assert.deepEqual(tokenizeMultilingual("مَوَاعِيد"), ["مواعيد"], "tashkeel removed");
  assert.deepEqual(tokenizeMultilingual("مــواعيد"), ["مواعيد"], "tatweel removed");
  assert.equal(foldArabic("إجمالي"), "اجمالي", "hamzated alef folds to bare alef");
  assert.equal(foldArabic("مستوى"), "مستوي", "alef maqsura folds to ya");
  assert.equal(foldArabic("تذكرة"), "تذكره", "ta marbuta folds to ha");
});

test("the definite article strips where a stem survives, and NOT where the word only looks like it", () => {
  // The gain.
  assert.deepEqual(tokenizeMultilingual("المريض"), ["مريض"]);
  assert.deepEqual(tokenizeMultilingual("الطلاب"), ["طلاب"]);
  assert.deepEqual(tokenizeMultilingual("الحقل"), ["حقل"], "a three-letter stem is a real root and must survive");
  // The over-strip this ordering exists to prevent: ألوان begins with hamza-on-alef, not with the
  // article. Fold first and it becomes الوان, the article strips, and the word is وان.
  assert.deepEqual(tokenizeMultilingual("ألوان"), ["الوان"]);
  assert.equal(stripArabicArticle("الو"), "الو", "below the floor, nothing is stripped");
});

test("stopwords are dropped from a query and never from the decision about understanding it", () => {
  assert.deepEqual(contentTokens("book an appointment slot"), ["book", "appointment", "slot"]);
  assert.deepEqual(contentTokens("قراءات المستشعرات في الحقل"), ["قراءات", "مستشعرات", "حقل"]);
});

/* ------------------------------------------------------------- a query that means nothing matches nothing */

test("a non-empty query the tokeniser cannot read matches NOTHING, in both modes", () => {
  // The M5.52 defect, in its general form. An Arabic query used to tokenise to zero tokens, and a
  // zero-token query trivially matched all 226 entities ranked by key — 18 of 24 Arabic baseline
  // queries did exactly that. Arabic now tokenises; a script that still does not must fail closed.
  for (const mode of ["strict", "purpose"]) {
    const res = search(corpus, { q: "測試文字", mode }, index);
    assert.equal(res.total, 0, `${mode}: an unreadable query must not match the corpus`);
    assert.ok(res.diagnostics.some((d) => d.code === "query-not-understood"), `${mode}: and it must say so`);
  }
  // An EMPTY query is different: it is "no query", and browsing the whole corpus is correct.
  assert.equal(search(corpus, { q: "" }, index).total, corpus.entities.length);
});

test("an unknown mode is refused by name rather than silently treated as strict", () => {
  const res = search(corpus, { q: "appointment", mode: "fuzzy" }, index);
  assert.equal(res.total, 0);
  assert.deepEqual(res.diagnostics.map((d) => d.code), ["unknown-mode"]);
});

/* ------------------------------------------------------------------------------ the two matching rules */

test("strict mode still requires every token; purpose mode requires half, rounded up", () => {
  const q = "gradebook of student scores";
  assert.equal(search(corpus, { q, mode: "strict" }, index).total, 0, "no entry contains all four words");
  const loose = search(corpus, { q, mode: "purpose" }, index);
  assert.ok(loose.total > 0);
  assert.equal(loose.query.minCoverage, 2, "three content tokens -> ceil(3/2)");
  for (const r of loose.results) {
    const landed = new Set(r.matches.filter((m) => m.reason === "keyword").map((m) => m.token));
    assert.ok(landed.size >= loose.query.minCoverage, `${r.key} must clear the threshold it was admitted by`);
  }
});

test("every purpose result reports the reader's words it did NOT match", () => {
  const res = search(corpus, { q: "turn an irrigation valve on remotely", mode: "purpose" }, index);
  assert.ok(res.total > 0);
  const power = find(res, "iot:DevicePowerControl");
  assert.ok(power, "the control that does this must be in the result set");
  assert.ok(Array.isArray(power.unmatchedTokens));
  // Every token is accounted for exactly once: matched or reported unmatched.
  for (const r of res.results) {
    const landed = r.matches.filter((m) => m.reason === "keyword").map((m) => m.token);
    assert.deepEqual([...landed, ...r.unmatchedTokens].sort(), [...res.query.tokens].sort(), `${r.key}`);
  }
  // Strict mode admits nothing partial, so its unmatched list is empty by construction.
  for (const r of search(corpus, { q: "telemetry", mode: "strict" }, index).results) assert.deepEqual(r.unmatchedTokens, []);
});

/* ------------------------------------------------------------------------------- the vocabulary itself */

test("the vocabulary covers every implemented entry in both languages, and no proposal", () => {
  const cov = purposeCoverage(corpus);
  const implemented = corpus.entities.filter((e) => e.availability === "implemented");
  const vocab = loadPurposeVocabulary();
  assert.equal(Object.keys(vocab.entries).length, 167);
  for (const e of implemented) {
    const v = vocab.entries[e.key];
    assert.ok(v, `${e.key} has no purpose line`);
    assert.ok(v.en?.purpose && v.ar?.purpose, `${e.key} must carry both languages`);
    assert.ok((v.en.terms ?? []).length && (v.ar.terms ?? []).length, `${e.key} must carry terms in both`);
  }
  // A proposal deliberately has none: it does not exist yet, and writing what it would be for would
  // read as editorial intent the roadmap row does not carry.
  for (const e of corpus.entities.filter((e) => e.availability === "proposed")) assert.equal(vocab.entries[e.key], undefined);
  assert.equal(cov["module-export"].covered, 36);
  assert.equal(cov["module-export"].en, 36);
  assert.equal(cov["module-export"].ar, 36);
});

test("a vocabulary key that names no entity is an error, not a warning", () => {
  const stale = { meta: {}, entries: { "component:does-not-exist": { en: { purpose: "x", terms: [] } } } };
  assert.throws(() => withPurpose(bare, stale), /not in the corpus/);
});

test("a purpose term is a word a team would type, not a word that matches everything", () => {
  const banned = new Set(["component", "components", "element", "ui", "widget", "control", "thing", "عنصر", "مكون", "واجهة"]);
  const vocab = loadPurposeVocabulary();
  for (const [key, v] of Object.entries(vocab.entries)) {
    for (const lang of ["en", "ar"]) {
      for (const term of v[lang].terms ?? []) {
        assert.ok(term.trim().length > 1, `${key}/${lang}: an empty term`);
        assert.ok(!banned.has(term.trim().toLowerCase()), `${key}/${lang}: "${term}" would match everything`);
      }
    }
  }
});

/* ------------------------------------------------------------------------------- IoT module exports */

test("IoT module exports are a separate kind that leaves the catalogue counts alone", () => {
  const kinds = {};
  for (const e of corpus.entities) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
  assert.equal(kinds["module-export"], 36);
  // The M5.52 preservation figures, re-asserted against the live manifests through the corpus.
  const catalogue = corpus.entities.filter((e) => e.availability === "implemented" && e.kind !== "module-export");
  assert.equal(catalogue.filter((e) => e.kind === "component" || e.kind === "recipe").length, 109);
  assert.equal(catalogue.filter((e) => e.kind === "block").length, 22);
  assert.equal(corpus.entities.filter((e) => e.availability === "proposed").length, 95);
});

test("a module export claims React only, no verification, and no place in the CLI registry", () => {
  for (const e of corpus.entities.filter((e) => e.kind === "module-export")) {
    assert.deepEqual(e.platforms, ["React"]);
    assert.equal(e.inCliRegistry, false);
    assert.equal(e.integrated, false, "shipped in a package is not integrated into the catalogue");
    assert.deepEqual(e.evidence, {});
    assert.match(e.platformNote, /Experimental/);
    const state = capabilityState(e, "React");
    assert.equal(state.verifiedPlatformSupport, "not-implemented");
    assert.equal(state.published, false);
    assert.equal(state.installable, true, "it is a real export of a real package");
  }
});

test("the iot industry now reaches installable entries, which was the P1 gap", () => {
  const res = search(corpus, { facets: { industry: ["iot"] }, limit: null }, index);
  const installable = res.results.filter((r) => r.installable);
  assert.ok(installable.length >= 36, `iot reached ${installable.length} installable entries; M5.52 measured 0`);
  // And every one of them says what it is: a module export, not a catalogue component.
  for (const r of installable) assert.equal(r.kind, "module-export");
});

test("the four queries M5.52 measured at zero now return something buildable", () => {
  for (const q of ["telemetry", "device monitoring", "sensor readings", "inventory"]) {
    const res = search(corpus, { q, mode: "purpose" }, index);
    assert.ok(res.total > 0, `"${q}" returned nothing`);
    assert.ok(res.results.some((r) => r.installable), `"${q}" returned only proposals`);
  }
});

/* --------------------------------------------------------------------------- the frozen evaluation */

test("the frozen query set passes its own rule, and the vocabulary is what passes it", () => {
  const withVocab = runEvaluation({ mode: "purpose" });
  assert.equal(withVocab.rows.length, 48);
  assert.ok(withVocab.passes, `pass rule not met: ${JSON.stringify(withVocab.pass)}`);
  assert.ok(withVocab.overall.answered >= 40);
  assert.equal(withVocab.overall.empty, 0);
  assert.equal(withVocab.overall.wrong, 0);

  // Attribution: the same queries, the same mode, no vocabulary. This is the baseline re-measured, and
  // a pass that did not depend on the vocabulary would be a pass the vocabulary did not earn.
  const without = runEvaluation({ mode: "purpose", vocabulary: false });
  assert.ok(!without.passes, "the vocabulary-free arm must NOT pass");
  assert.ok(without.overall.answered < withVocab.overall.answered);
});

test("the evaluation is deterministic: the same tree gives the same verdicts", () => {
  const a = runEvaluation({ mode: "purpose" });
  const b = runEvaluation({ mode: "purpose" });
  assert.deepEqual(a.rows, b.rows);
});

test("no term is a copy of a frozen query string", () => {
  // The contamination rule 4 of CRITERIA.md exists to catch. Committing the queries first proves the
  // ORDER; it does not prove that no answer was later written into the data. This does. Five terms
  // failed this when it was first run and were removed; the pass rule held at 42 of 48 either way,
  // so they were not load-bearing — which is the only reason the run before them still stands.
  const norm = (x) => x.toLowerCase().replace(/\s+/g, " ").trim();
  const queries = new Set(SPEC.intents.flatMap((i) => [norm(i.en), norm(i.ar)]));
  const vocab = loadPurposeVocabulary();
  for (const [key, v] of Object.entries(vocab.entries)) {
    for (const lang of ["en", "ar"]) {
      for (const term of v[lang].terms ?? []) {
        assert.ok(!queries.has(norm(term)), `${key}/${lang}: "${term}" is a test query written into the data`);
      }
    }
  }
});

test("the term lists are load-bearing, and the sentences alone are not enough — measured, not assumed", () => {
  // Strip every term list and re-run the frozen set. This attributes the result between the two halves
  // of the vocabulary instead of claiming one of them works.
  //
  // MEASURED: sentences alone answer 13 of 48, with 24 empty and 7 wrong, against 42 of 48 for the
  // whole vocabulary and 0 of 48 for no vocabulary at all. So recall lives in the term lists, and a
  // one-line purpose sentence per entry would NOT have been enough. That is a finding about the shape
  // of the ask — a product team's words are mostly synonyms for a component's name — and it is the
  // number the Codex handoff has to carry, because a manifest that gains a description field and no
  // synonym field buys about a third of this.
  const vocab = loadPurposeVocabulary();
  const sentencesOnly = { meta: vocab.meta, entries: Object.fromEntries(Object.entries(vocab.entries).map(([k, v]) => [k, { en: { purpose: v.en.purpose, terms: [] }, ar: { purpose: v.ar.purpose, terms: [] } }])) };
  const run = runEvaluation({ mode: "purpose", corpus: withPurpose(bare, sentencesOnly) });
  assert.ok(run.overall.answered > 0, "the sentences must contribute something");
  assert.ok(run.overall.answered < 40, "if sentences alone passed, the terms would be unexplained weight");
  assert.ok(!run.passes, "sentences alone must not meet the pass rule");
  const full = runEvaluation({ mode: "purpose" });
  assert.ok(full.overall.answered > run.overall.answered * 2, "the terms more than double the answered count");
});

test("a regular plural reaches the entity named after its singular, in both languages", () => {
  // The defect: prefix matching is one-directional, so `alerts` could not reach `Alert` and
  // `تنبيهات` could not reach `تنبيه`. Both halves of M5.54's rule 1, asserted on the real corpus.
  for (const [q, lang] of [["alerts", "en"], ["تنبيهات", "ar"]]) {
    const res = search(corpus, { q, limit: 20, mode: "purpose" });
    const hit = res.results.find((r) => r.key === "component:alert");
    assert.ok(hit, `${lang}: "${q}" must reach component:alert`);
    const m = hit.matches.find((x) => x.kind === "singular");
    assert.ok(m, `${lang}: the match must be recorded as a singular fold, not as an exact match`);
  }
});

test("the singular fold never beats the reader who typed the name exactly", () => {
  // A fold scored as `exact` would let a plural outrank a precise query. It is scored as a prefix.
  const plural = search(corpus, { q: "alerts", limit: 20, mode: "purpose" });
  const exact = search(corpus, { q: "alert", limit: 20, mode: "purpose" });
  const pScore = plural.results.find((r) => r.key === "component:alert")?.score;
  const eScore = exact.results.find((r) => r.key === "component:alert")?.score;
  assert.ok(eScore > pScore, `exact (${eScore}) must outscore the folded plural (${pScore})`);
});

test("the fold is applied to the query only — a corpus token ending in s is not stemmed", () => {
  // 96 corpus tokens end in `s` with a stem that is not itself a token. Folding the corpus would
  // corrupt them, so a query for the stem of such a word must NOT match it.
  assert.deepEqual(singularCandidates("as"), [], "a two-letter token has no candidate stem");
  assert.deepEqual(singularCandidates("access"), ["acces"], "the stem is offered, and simply hits nothing");
  // `acces` legitimately prefix-matches `access`, which is pre-existing behaviour and not the fold's
  // business. What the fold must NOT do is add a match of its own: `acces` folds to `acce`, which is a
  // prefix of `accordion`, and an earlier draft of this change scored that as a hit. A folded attempt
  // is therefore an exact match only, and this asserts the compounding is gone.
  const res = search(corpus, { q: "acces", limit: 30, mode: "strict" });
  const folded = res.results.flatMap((r) => r.matches.filter((m) => m.kind === "singular"));
  assert.deepEqual(folded, [], `the fold must contribute nothing here, got ${JSON.stringify(folded.map((m) => m.value))}`);
});

test("a broken Arabic plural is still not folded — it is listed, or it does not match", () => {
  // The rule from M5.53 is unchanged: `مواعيد` is not reachable from `موعد` by any suffix rule, and
  // inventing one would invent words. It matches only because a vocabulary lists both forms.
  assert.deepEqual(singularCandidates("مواعيد"), [], "no stem is proposed for a broken plural");
});

test("a term the query covers in full outranks one it covers in part", () => {
  // M5.54 rule 2. The case: "recent activity log for audit" in Arabic. `component:timeline` carries
  // `سجل النشاط` (activity log), every word of which the reader typed. `iot:DeviceActivity` carries
  // `سجل الجهاز` — device log — and the reader never said device, yet it led the results because it
  // picked up one extra prefix match. The rule is about the pair, not about the entity, so it cannot
  // be aimed at a kind, a package or a domain.
  const res = search(corpus, { q: "سجل النشاط الأخير للتدقيق", limit: 20, mode: "purpose" });
  assert.equal(res.results[0]?.key, "component:timeline", "the generic catalogue entry must lead a generic query");
  const device = find(res, "iot:DeviceActivity");
  assert.ok(device, "the device entry is still a result — this demotes, it does not hide");
  assert.ok(res.results[0].score > device.score, "and it must be demoted on score, not on a tiebreak");
  const full = res.results[0].matches.filter((m) => m.fullTerm);
  assert.equal(full.length, 2, "both of Timeline's matches are on a term the query covered in full");
  assert.equal(device.matches.filter((m) => m.fullTerm).length, 0, "none of the device entry's are");
});

test("the full-term bonus is not applied to a single-word term", () => {
  // A one-word value is trivially covered, so rewarding it would just rescale every score and change
  // no ordering. Asserted because it is the difference between a rule and an arbitrary multiplier.
  const res = search(corpus, { q: "timeline", limit: 5, mode: "strict" });
  const hit = find(res, "component:timeline");
  assert.ok(hit, "a direct query still finds it");
  for (const m of hit.matches) {
    const words = tokenizeMultilingual(m.value);
    if (words.length < 2) assert.equal(m.fullTerm, false, `"${m.value}" is one word and must take no bonus`);
  }
});

/* ------------------------------------------------- compatibility with the canonical metadata */

test("the canonical block descriptions describe composition, not purpose — and add no recall", () => {
  // THE CORRECTION TO M5.53's HANDOFF. That report said a `description` field would buy about a third
  // of the result. The figure behind it (13 of 48) was measured on the vocabulary's own PURPOSE
  // sentences with their term lists stripped — not on a description field as this repository actually
  // writes one.
  //
  // `blocks.manifest.json` already has `description` on all 22 blocks, written by its owner, and every
  // one of them says what the block is MADE OF: "Card + inputs + a primary and a provider button".
  // A team describing what they are building says "let a returning user sign in". Measured here: those
  // 22 real descriptions answer exactly as many queries as no metadata at all.
  const bare = buildCorpus();
  const known = new Set(bare.entities.map((e) => e.key));
  const canonical = adaptCanonical();
  const entries = Object.fromEntries(Object.keys(canonical.entries).filter((k) => known.has(k)).map((k) => [k, canonical.entries[k]]));
  assert.equal(Object.keys(entries).length, 22, "all 22 blocks name a corpus entity");
  for (const v of Object.values(entries)) assert.ok(v.en.purpose, "each carries an English sentence");

  const withCanonical = runEvaluation({ mode: "purpose", corpus: withPurpose(bare, { meta: canonical.meta, entries }) });
  const withNothing = runEvaluation({ mode: "purpose", corpus: bare });
  assert.equal(withCanonical.overall.answered, withNothing.overall.answered,
    `the canonical descriptions must be measured, not assumed: ${withCanonical.overall.answered} vs ${withNothing.overall.answered} answered`);

  // If this ever fails, the manifest's descriptions have changed KIND, and the handoff's argument has
  // to be re-measured rather than restated.
});

test("the compatibility checker reads the vocabulary's own shape, so a P12-shaped file needs no adapter", () => {
  // The P12 candidate is not reachable from a cloud session. What can be asserted is that the reader
  // handles the shape the handoff asks for, so the check runs unchanged when the file arrives.
  const path = new URL("../vocabulary/business-purpose.json", import.meta.url).pathname;
  const round = adaptCanonical(path);
  assert.equal(Object.keys(round.entries).length, 167, "every record is read back");
  const sample = round.entries["component:alert"];
  assert.ok(sample.en.purpose && sample.en.terms.length, "an English sentence and term list survive");
  assert.ok(sample.ar.purpose && sample.ar.terms.length, "and the Arabic half too");
});

test("a term list is read from a terms field — it is never derived from prose", () => {
  // CLOSES NEGATIVE-CONTROL HOLE C23. That arm made the reader split a composition description into
  // words and call the result a term list. Every assertion still passed, because splitting composition
  // prose yields composition words, which answer no purpose query — so RECALL was unchanged at 3 of 48
  // while section 2 of the tool's own output went from "0 of 22 term lists" to "22 of 22". The recall
  // measurement was robust; the field inventory was simply not asserted. A tool that reports what a
  // file carries has to be checked on that report, not only on the number it derives from it.
  const blocks = adaptCanonical();
  for (const [key, v] of Object.entries(blocks.entries)) {
    for (const lang of ["en", "ar"]) {
      assert.deepEqual(v[lang].terms, [], `${key}/${lang}: blocks.manifest.json has no terms field, so none may be reported`);
    }
  }
  // And the positive half: a file that really does carry terms is read as carrying them.
  const vocab = adaptCanonical(new URL("../vocabulary/business-purpose.json", import.meta.url).pathname);
  assert.ok(vocab.entries["component:alert"].en.terms.length > 0, "a real terms field is still read");
});

/* ------------------------------------------------------------ M5.55: the additive-only acceptance */

// The baseline is committed as a FIXTURE. Pointing a gate at a path under /mnt/project-files would
// make it depend on a network mount that is last-write-wins and absent in CI — a gate that cannot run
// is not a gate.
const BASELINE = new URL("fixtures/canonical-baseline.json", import.meta.url).pathname;
const ROOT_URL = (p) => new URL(`../../../${p}`, import.meta.url).pathname;
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

test("the acceptance checks pass on the canonical files exactly as they stand", () => {
  // The additive-only checks are tripwires on a DELIVERY. They must be silent on an unchanged file,
  // or every real failure arrives next to a false one. A2 is the delicate one: the baseline hashed
  // each record in the FILE's own key order, and an earlier draft rebuilt it in SORTED order, which
  // produced a different string for byte-identical data and failed all 22 blocks.
  for (const f of ["blocks.manifest.json", "components.manifest.json"]) {
    const rows = byId(acceptance({ canonicalPath: ROOT_URL(f), baselinePath: BASELINE }));
    for (const id of ["A0", "A1", "A2", "A3", "A4", "A5"]) {
      assert.equal(rows[id]?.ok, true, `${f}: ${id} must pass unchanged — ${rows[id]?.detail}`);
    }
  }
});

test("the committed baseline carries a hash of each file OUTSIDE its records bag, and it reproduces", () => {
  // A hash nobody can regenerate is not evidence. This recomputes both values from the canonical files
  // as they stand, so the committed baseline is verifiable rather than asserted — and a baseline left
  // behind by a change to the manifests is caught here rather than by a confusing A4 failure later.
  const base = JSON.parse(readFileSync(BASELINE, "utf8"));
  for (const [file, bagKey] of [["components.manifest.json", "components"], ["blocks.manifest.json", "blocks"]]) {
    const recorded = base.files[file]?.outsideBagSha256;
    assert.ok(recorded, `${file}: the baseline must carry outsideBagSha256`);
    const j = JSON.parse(readFileSync(ROOT_URL(file), "utf8"));
    assert.equal(recorded, sha256(outsideBag(j, bagKey)), `${file}: recorded hash must reproduce from the file on disk`);
  }
});

test("a destructive change OUTSIDE the records bag fails A4 — the additive gate's blind spot", () => {
  // CODEX FINDING 4905635621, reproduced and closed. Before this, A2 and A3 walked the records bag only
  // and A4 compared top-level KEY NAMES, so a candidate could keep every key, destroy the canonical
  // metadata behind them and pass: a real reference delivery that replaced `categoryDefinitions` with
  // `{}` and flipped `platformDefinitions.React.distribution.published` to false reported 13/13, exit 0.
  // Both shapes are asserted, because a blanked map and a flipped boolean fail differently in principle
  // and identically here only if the whole region is hashed.
  const dir = mkdtempSync(join(tmpdir(), "kx-outside-bag-"));
  const live = JSON.parse(readFileSync(ROOT_URL("components.manifest.json"), "utf8"));
  const write = (name, mutate) => {
    const j = JSON.parse(JSON.stringify(live));
    mutate(j);
    const at = join(dir, name);
    writeFileSync(at, JSON.stringify(j, null, 2));
    return at;
  };
  const cases = [
    ["categories-destroyed.json", (j) => { j.categoryDefinitions = {}; }],
    ["published-falsified.json", (j) => { j.platformDefinitions.React.distribution.published = false; }],
    ["schema-rewritten.json", (j) => { j.$description = "something else entirely"; }],
  ];
  for (const [name, mutate] of cases) {
    const rows = byId(acceptance({ canonicalPath: write(name, mutate), baselinePath: BASELINE, asFile: "components.manifest.json" }));
    assert.equal(rows.A4?.ok, false, `${name}: A4 must reject a value changed outside the records bag`);
    assert.match(rows.A4.detail, /outside the "components" bag differs/, `${name}: and say which region — ${rows.A4?.detail}`);
    // The records bag is untouched in every case, so the per-record checks must stay GREEN. A4 carries
    // this alone; if A2 went red too the diagnosis would point at the wrong half of the file.
    for (const id of ["A1", "A2", "A3", "A5"]) assert.equal(rows[id]?.ok, true, `${name}: ${id} must stay green — ${rows[id]?.detail}`);
  }
  // Positive control, same temp directory: an untouched copy still passes, so the check is not simply
  // failing on everything written to /tmp.
  const clean = byId(acceptance({ canonicalPath: write("untouched.json", () => {}), baselinePath: BASELINE, asFile: "components.manifest.json" }));
  assert.equal(clean.A4?.ok, true, `an unmodified copy must still pass — ${clean.A4?.detail}`);
  rmSync(dir, { recursive: true, force: true });
});

test("a baseline that cannot answer the question fails A4 rather than passing with a note", () => {
  // The vacuous pass this whole family exists to prevent. A baseline predating the outside-bag hash
  // would otherwise report success over an UNCHECKED region, which reads exactly like a real pass.
  const dir = mkdtempSync(join(tmpdir(), "kx-stale-baseline-"));
  const base = JSON.parse(readFileSync(BASELINE, "utf8"));
  delete base.files["components.manifest.json"].outsideBagSha256;
  const at = join(dir, "baseline-without-the-hash.json");
  writeFileSync(at, JSON.stringify(base, null, 2));
  const rows = byId(acceptance({ canonicalPath: ROOT_URL("components.manifest.json"), baselinePath: at, asFile: "components.manifest.json" }));
  assert.equal(rows.A4?.ok, false, "a baseline with no outsideBagSha256 must FAIL A4");
  assert.match(rows.A4.detail, /UNCHECKED|regenerate the baseline/, `and say so in terms — ${rows.A4?.detail}`);
  rmSync(dir, { recursive: true, force: true });
});

test("a renamed or added top-level key still fails A4, reported apart from the values", () => {
  // The behaviour that existed before the correction, preserved. A reader fixing a renamed key should
  // not be told about values, and the two diagnostics must stay distinguishable.
  const dir = mkdtempSync(join(tmpdir(), "kx-top-keys-"));
  const j = JSON.parse(readFileSync(ROOT_URL("components.manifest.json"), "utf8"));
  j.somethingNew = true;
  const at = join(dir, "extra-top-level-key.json");
  writeFileSync(at, JSON.stringify(j, null, 2));
  const rows = byId(acceptance({ canonicalPath: at, baselinePath: BASELINE, asFile: "components.manifest.json" }));
  assert.equal(rows.A4?.ok, false, "an added top-level key must fail A4");
  assert.match(rows.A4.detail, /^top-level keys: now /, `and the key-name diagnostic leads — ${rows.A4?.detail}`);
  rmSync(dir, { recursive: true, force: true });
});

test("a baseline with no records for the file under test FAILS instead of passing vacuously", () => {
  // CLOSES THE DEFECT THAT MADE FOUR BROKEN ARMS LOOK IDENTICAL. Identity used to come from the
  // candidate's FILENAME, so a candidate saved under any other name matched nothing: A1 reported
  // "all 0 records present" and PASSED, and A2 and A3 passed over an empty set. A vacuously green
  // additive-only check is worse than none, because it reads exactly like a real one.
  const rows = byId(acceptance({ canonicalPath: ROOT_URL("blocks.manifest.json"), baselinePath: BASELINE, asFile: "no-such-file.json" }));
  assert.equal(rows.A0?.ok, false, "A0 must fail when the baseline covers no record of this file");
  assert.equal(rows.A1, undefined, "and no per-record check may report at all, in either direction");
});

test("`--as` decides which baselined file a candidate replaces — the filename never does", () => {
  // DISTINGUISHES ARM C25 FROM C26. Both are caught by the assertion above, so the control runner
  // reported them as one identical failure set: two different defects, one signature. This asserts
  // C25's own consequence — that identity is NOT taken from the candidate's name. Pointing the blocks
  // file at the components baseline must compare it against 109 records and find all 22 missing,
  // which can only happen if `--as` is honoured over the filename.
  const rows = byId(acceptance({ canonicalPath: ROOT_URL("blocks.manifest.json"), baselinePath: BASELINE, asFile: "components.manifest.json" }));
  assert.equal(rows.A0?.ok, true, "the components baseline does carry records, so A0 passes");
  assert.match(rows.A0.detail, /109 baselined records of components\.manifest\.json/, `compared against the file --as named, not the one on disk — ${rows.A0?.detail}`);
  assert.equal(rows.A1?.ok, false, "and every component record is absent from the blocks file, so A1 is RED");
});

test("the reader understands the field-major shape the metadata request asks for", () => {
  // The request specifies `purpose: {en, ar}` and `terms: {en: [], ar: []}`. The reader understood
  // only the language-major `{en: {purpose}}`, so the request asked for a shape its own checker could
  // not read — and a field-major purpose reached `.trim()` as an OBJECT and crashed the run.
  const { entries } = adaptCanonical(ROOT_URL("scripts/create-discovery/test/fixtures/field-major.json"));
  const v = entries["block:sign-in"];
  assert.equal(v.en.purpose, "let a returning user sign in", "English purpose read from purpose.en");
  assert.equal(v.ar.purpose, "تمكين مستخدم عائد من تسجيل الدخول", "Arabic purpose read from purpose.ar");
  assert.deepEqual(v.en.terms, ["login", "sign in"], "English terms read from terms.en");
  assert.deepEqual(v.ar.terms, ["تسجيل الدخول"], "Arabic terms read from terms.ar");
});

test("a value of the wrong type is reported as unreadable — never thrown, never silently empty", () => {
  // A crash is not a measurement, it is the absence of one. A gate that dies on malformed input
  // reports nothing about the input it did read.
  const { entries } = adaptCanonical(ROOT_URL("scripts/create-discovery/test/fixtures/field-major.json"));
  const bad = entries["block:malformed"];
  assert.equal(bad.en.purpose, "", "a non-string purpose contributes no text");
  assert.deepEqual(bad.en.terms, [], "a non-array terms contributes none");
  assert.ok(bad.en.unreadable.some((m) => m.includes("purpose")), `the purpose is REPORTED unreadable, not swallowed — got ${JSON.stringify(bad.en.unreadable)}`);
  assert.ok(bad.en.unreadable.some((m) => m.includes("terms")), "and the terms too");
});

test("A6 excludes the frozen rows this delivery cannot reach, and names them", () => {
  // A6 was per file while it measures the WHOLE delivery, and its threshold asked for >= 40 of 48,
  // which is unreachable by construction: eight rows expect `iot:` module exports that neither
  // canonical manifest carries. The number was assumed, not measured.
  const r = acceptanceRecall([ROOT_URL("components.manifest.json"), ROOT_URL("blocks.manifest.json")]);
  assert.match(r.detail, /of 40 in-scope rows/, `exactly 40 of the 48 rows are in scope — ${r.detail}`);
  assert.match(r.detail, /8 rows out of scope \(a1,a2,a3,a4/, "and the excluded ids are named, not silently dropped");
  assert.match(r.detail, /iot: entities/, "with the namespace that caused the exclusion");
  assert.equal(r.ok, false, "today's canonical files carry no purpose metadata, so A6 must be RED");
});
