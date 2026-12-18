/**
 * Is a canonical metadata file compatible with the business-purpose vocabulary, and would it carry the
 * same recall?
 *
 * Written for M5.54 because the Codex P12 metadata candidate the brief names is not reachable from a
 * cloud session: no file under the named milestone directories mentions it, no PR or issue body does,
 * no branch carries it, and no Trello card describes it. Rather than check a compatibility claim
 * against an artifact nobody can read, this checks it against the canonical files that ARE in the
 * repository — and will check the P12 file unchanged the moment it exists, via --canonical.
 *
 * Four questions, in the order they matter:
 *
 *   1. KEYS      — does every vocabulary key name a canonical record, and which records have neither?
 *   2. FIELDS    — does the canonical side carry a purpose sentence and a term list, per language?
 *   3. CONFLICTS — where both sides describe the same record, do they disagree?
 *   4. RECALL    — substitute the canonical metadata for the local vocabulary and run the frozen
 *                  48-query set. This is the only one of the four that is a measurement rather than
 *                  an inventory, and it is the one the metadata decision turns on.
 *
 * This script READS canonical files and never writes them. `components.manifest.json`,
 * `blocks.manifest.json` and `docs/business-capabilities.json` are Codex-owned.
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { buildCorpus, ROOT } from "../corpus.mjs";
import { contentTokens, withPurpose } from "./normalise.mjs";
import { loadPurposeVocabulary } from "./load.mjs";
import { runEvaluation } from "../evaluation/evaluate.mjs";

const read = (p) => JSON.parse(readFileSync(p, "utf8"));

/**
 * Read a canonical file into the vocabulary's own shape, so the two can be compared at all.
 *
 * `shape` says how a record's text is found. A P12 file is read by the same code: point --canonical at
 * it and, if its records carry `purpose`/`terms` per language, it needs no new adapter.
 */
export function adaptCanonical(path = `${ROOT}blocks.manifest.json`) {
  const j = read(path);
  const bag = j.components ?? j.blocks ?? j.families ?? j.entries ?? j.records ?? j;
  const rows = Array.isArray(bag) ? bag : Object.entries(bag).map(([k, v]) => ({ __key: k, ...v }));
  const prefix = j.components ? "component" : j.blocks ? "block" : j.families ? "capability-row" : "";
  const entries = {};
  for (const r of rows) {
    const id = r.__key ?? r.id ?? r.key;
    const key = String(id).includes(":") ? String(id) : `${prefix}:${id}`;
    // THREE recognised shapes, in this order:
    //
    //   language-major  { en: { purpose, terms }, ar: {…} }   the vocabulary's own
    //   field-major     { purpose: { en, ar }, terms: { en: [], ar: [] } }
    //   plain           { description: "…" }                   English only
    //
    // Field-major is the shape `M5.55-CODEX-METADATA-REQUEST.json` asks for, and an earlier draft of
    // this reader did not recognise it: the request asked for a shape its own checker could not read,
    // and a field-major `purpose` reached `.trim()` as an OBJECT and crashed the run. So the values
    // are coerced here and anything of the wrong type is reported as text that could not be read
    // rather than being allowed to throw — a crash is not a measurement.
    const perLang = (lang) => {
      const langMajor = r[lang];
      const purposeRaw =
        langMajor?.purpose ??
        (r.purpose && typeof r.purpose === "object" ? r.purpose[lang] : lang === "en" ? r.purpose : undefined) ??
        (lang === "en" ? r.description ?? r.$description : undefined);
      const termsRaw =
        langMajor?.terms ??
        (r.terms && !Array.isArray(r.terms) && typeof r.terms === "object" ? r.terms[lang] : lang === "en" ? r.terms : undefined) ??
        (lang === "en" ? r.synonyms : undefined);
      const purpose = typeof purposeRaw === "string" ? purposeRaw : "";
      const terms = Array.isArray(termsRaw) ? termsRaw.filter((t) => typeof t === "string") : [];
      const unreadable = [];
      if (purposeRaw !== undefined && typeof purposeRaw !== "string") unreadable.push(`purpose is ${Array.isArray(purposeRaw) ? "an array" : typeof purposeRaw}, not a string`);
      if (termsRaw !== undefined && !Array.isArray(termsRaw)) unreadable.push(`terms is ${typeof termsRaw}, not an array`);
      return { purpose, terms, unreadable };
    };
    entries[key] = { en: perLang("en"), ar: perLang("ar") };
  }
  return { meta: { source: path, records: rows.length }, entries };
}

function report(canonicalPath) {
  const bare = buildCorpus();
  const known = new Set(bare.entities.map((e) => e.key));
  const mine = loadPurposeVocabulary();
  const theirs = adaptCanonical(canonicalPath);

  console.log(`# canonical compatibility\n`);
  console.log(`canonical file : ${canonicalPath}`);
  console.log(`records read   : ${theirs.meta.records}`);
  console.log(`vocabulary     : ${Object.keys(mine.entries).length} entries\n`);

  // 1. keys
  const theirKeys = Object.keys(theirs.entries);
  const orphans = theirKeys.filter((k) => !known.has(k));
  const overlap = theirKeys.filter((k) => mine.entries[k]);
  const onlyMine = Object.keys(mine.entries).filter((k) => !theirs.entries[k]);
  // `docs/business-capabilities.json` keys FAMILIES (A, B, C …) while the corpus keys capability
  // ROWS, so every family reads as an orphan here. That is a key-shape mismatch between two files,
  // not 30 broken references, and the report says so rather than printing the number bare.
  console.log(`## 1 keys`);
  console.log(`   canonical keys that name no corpus entity : ${orphans.length}${orphans.length ? ` (${orphans.slice(0, 5).join(", ")})` : ""}`);
  console.log(`   described by both sides                   : ${overlap.length}`);
  console.log(`   described only by the vocabulary          : ${onlyMine.length}\n`);

  // 2. fields
  const has = { enPurpose: 0, enTerms: 0, arPurpose: 0, arTerms: 0 };
  for (const v of Object.values(theirs.entries)) {
    if (v.en.purpose) has.enPurpose += 1;
    if (v.en.terms.length) has.enTerms += 1;
    if (v.ar.purpose) has.arPurpose += 1;
    if (v.ar.terms.length) has.arTerms += 1;
  }
  console.log(`## 2 fields present on the canonical side`);
  console.log(`   English purpose sentence : ${has.enPurpose} of ${theirs.meta.records}`);
  console.log(`   English term list        : ${has.enTerms} of ${theirs.meta.records}`);
  console.log(`   Arabic  purpose sentence : ${has.arPurpose} of ${theirs.meta.records}`);
  console.log(`   Arabic  term list        : ${has.arTerms} of ${theirs.meta.records}\n`);

  // 3. conflicts
  const conflicts = [];
  for (const k of overlap) {
    for (const lang of ["en", "ar"]) {
      const a = (mine.entries[k][lang].purpose ?? "").trim();
      const b = (theirs.entries[k][lang].purpose ?? "").trim();
      if (a && b && a !== b) conflicts.push({ key: k, lang, vocabulary: a, canonical: b });
    }
  }
  console.log(`## 3 records where both sides carry a sentence and the sentences differ: ${conflicts.length}`);
  for (const c of conflicts.slice(0, 8)) {
    console.log(`   ${c.key}/${c.lang}`);
    console.log(`      vocabulary: ${c.vocabulary}`);
    console.log(`      canonical : ${c.canonical}`);
  }
  if (conflicts.length > 8) console.log(`   … and ${conflicts.length - 8} more`);
  console.log(`   NOTE a difference is not a defect. Two sentences can both be true; which one a\n        catalogue page shows is the owner's call, and the vocabulary never writes to the manifest.\n`);

  // 4. recall — the only measurement here
  const canonicalOnly = { meta: theirs.meta, entries: Object.fromEntries(theirKeys.filter((k) => known.has(k)).map((k) => [k, theirs.entries[k]])) };
  const arms = [
    ["canonical metadata alone", withPurpose(bare, canonicalOnly)],
    ["vocabulary alone", withPurpose(bare, mine)],
    ["no metadata at all", bare],
  ];
  console.log(`## 4 recall over the frozen 48-query set`);
  console.log(`   | arm | answered | partial | empty | wrong | pass |`);
  console.log(`   |---|---|---|---|---|---|`);
  for (const [label, corpus] of arms) {
    const r = runEvaluation({ mode: "purpose", corpus });
    console.log(`   | ${label} | ${r.overall.answered} | ${r.overall.partial} | ${r.overall.empty} | ${r.overall.wrong} | ${r.passes ? "PASS" : "FAIL"} |`);
  }
  console.log(`\n   The canonical arm is bounded by how many of the 48 queries' expected entities it\n   describes at all. Read it with section 1, not on its own.`);
  return { orphans, overlap, onlyMine, has, conflicts };
}


/* ------------------------------------------------------------------ M5.55: the additive-only checks */

/**
 * The acceptance object in `M5.55-CODEX-METADATA-REQUEST.json`, as code.
 *
 * "Additive only" is worth nothing as a promise and everything as a check, so it is one: a baseline
 * records every record id, its field names and a hash of its value, and a candidate file is additive
 * exactly when every baselined record is still there, no existing field moved, and the only new field
 * names are the two that were asked for.
 *
 * Returns one row per check with a boolean and the detail behind it. The caller exits non-zero if any
 * check fails; nothing here writes to a canonical file.
 */
export function acceptance({ canonicalPath, baselinePath, asFile = null, allowedNewFields = ["purpose", "terms"] }) {
  const base = read(baselinePath);
  const rows = [];
  const add = (id, ok, detail) => rows.push({ id, ok, detail });

  const j = read(canonicalPath);
  const bagKey = j.components ? "components" : j.blocks ? "blocks" : null;
  const prefix = bagKey === "components" ? "component" : bagKey === "blocks" ? "block" : "";
  if (!bagKey) {
    add("A0", false, `cannot find a components or blocks bag in ${canonicalPath}`);
    return rows;
  }
  const now = Object.fromEntries(Object.entries(j[bagKey]).map(([id, v]) => [`${prefix}:${id}`, v]));

  // Which baselined file is this candidate a replacement FOR?
  //
  // An earlier draft answered that from the candidate's FILENAME, and a candidate saved under any
  // other name matched nothing — so A1 reported "all 0 records present" and PASSED, A2 and A3 passed
  // over an empty set, and four deliberately broken arms produced one identical failure set. That is
  // the signature of a defective runner, not of four sound checks. Identity now comes from the bag
  // key, which is a property of the FILE's contents, and `--as` overrides it.
  const baselineFile = asFile ?? (bagKey === "components" ? "components.manifest.json" : "blocks.manifest.json");
  const baselined = Object.entries(base.records).filter(([, r]) => r.file === baselineFile);
  if (baselined.length === 0) {
    add("A0", false, `no baselined records for ${baselineFile} — every per-record check below would be vacuous`);
    return rows;
  }
  add("A0", true, `compared against the ${baselined.length} baselined records of ${baselineFile}`);

  // A1 — every baselined record still present
  const missing = baselined.filter(([k]) => !(k in now)).map(([k]) => k);
  add("A1", missing.length === 0, missing.length ? `${missing.length} removed or renamed: ${missing.slice(0, 5).join(", ")}` : `all ${baselined.length} records present`);

  // A2 — no existing field removed or changed
  const changed = [];
  for (const [k, r] of baselined) {
    const v = now[k];
    if (!v) continue;
    for (const f of r.fields) {
      if (!(f in v)) { changed.push(`${k}.${f} removed`); continue; }
    }
    // The baseline hashed each record in the FILE's own key order, so the comparison must too.
    // Rebuilding it in sorted order produces a different string for identical data — a false FAIL.
    const baselined = new Set(r.fields);
    const restricted = Object.fromEntries(Object.keys(v).filter((f) => baselined.has(f)).map((f) => [f, v[f]]));
    if (sha256(restricted) !== r.sha256) {
      // Distinguish a key REORDERING, which changes no data, from a changed value. The baseline
      // carries one hash per record, so the discriminator is whether a sorted rebuild matches
      // a sorted rebuild of the same values — it cannot, so compare the multiset of values.
      const sortedNow = sha256(Object.fromEntries([...r.fields].sort().filter((f) => f in v).map((f) => [f, v[f]])));
      const reordered = r.sha256Sorted ? sortedNow === r.sha256Sorted : null;
      changed.push(`${k} existing fields differ ${reordered === true ? "by key ORDER only" : reordered === false ? "in value" : "(baseline carries no sorted hash, so value vs key order is undetermined)"}`);
    }
  }
  add("A2", changed.length === 0, changed.length ? `${changed.length}: ${changed.slice(0, 5).join("; ")}` : "every existing field byte-identical");

  // A3 — only the requested new field names appear
  const unexpected = new Set();
  for (const [k, r] of baselined) {
    const v = now[k];
    if (!v) continue;
    for (const f of Object.keys(v)) if (!r.fields.includes(f) && !allowedNewFields.includes(f)) unexpected.add(f);
  }
  add("A3", unexpected.size === 0, unexpected.size ? `unrequested field(s): ${[...unexpected].join(", ")}` : `only ${allowedNewFields.join(" and ")} may be added`);

  // A4 — the file OUTSIDE the records bag is unchanged: the key names AND the values behind them.
  //
  // Key names alone were not enough, and the gap was not theoretical. A2 and A3 walk the records bag
  // only, and A6 builds its corpus from the LIVE manifests and imports just the candidate's purpose
  // metadata, so before this check nothing read the rest of the file at all. Measured on a real
  // reference delivery: replacing `categoryDefinitions` with `{}` — all eight definitions destroyed —
  // and flipping `platformDefinitions.React.distribution.published` to false reported **13/13 checks
  // passed, exit 0**. A destructive change signed off by the gate whose only purpose is to prove the
  // delivery was additive. Codex finding 4905635621.
  const expectedTop = base.files[baselineFile]?.topLevelKeys;
  const sameTop = expectedTop ? JSON.stringify(Object.keys(j)) === JSON.stringify(expectedTop) : null;
  // Reported apart from the key names, because a renamed key and a rewritten value are different
  // mistakes and a reader fixing one should not be told about the other.
  const expectedOuter = base.files[baselineFile]?.outsideBagSha256;
  const sameOuter = expectedOuter ? sha256(outsideBag(j, bagKey)) === expectedOuter : null;
  // A missing hash FAILS rather than passing with a note. A baseline that cannot answer the question
  // is exactly the vacuous pass this family of checks exists to prevent: it would read as a success.
  const a4detail = !expectedTop
    ? "no baseline for this file"
    : sameTop !== true
      ? `top-level keys: now ${Object.keys(j).join(",")}, was ${expectedTop.join(",")}`
      : sameOuter === null
        ? "top-level keys unchanged, but this baseline carries no outsideBagSha256, so the values outside the records bag are UNCHECKED — regenerate the baseline"
        : sameOuter === false
          ? `top-level keys unchanged, but a value outside the "${bagKey}" bag differs from the baseline`
          : `top-level keys unchanged, and every value outside the "${bagKey}" bag byte-identical`;
  add("A4", sameTop === true && sameOuter === true, a4detail);

  // A5 — no term is a frozen query string
  const spec = read(`${ROOT}scripts/create-discovery/evaluation/queries.json`);
  const norm = (s) => contentTokens(s).join(" ");
  const queries = new Set(spec.intents.flatMap((i) => [norm(i.en), norm(i.ar)]));
  const contaminated = [];
  for (const [k, v] of Object.entries(now)) {
    for (const lang of ["en", "ar"]) {
      for (const t of v?.terms?.[lang] ?? []) if (queries.has(norm(t))) contaminated.push(`${k}/${lang}: "${t}"`);
    }
  }
  add("A5", contaminated.length === 0, contaminated.length ? contaminated.slice(0, 5).join("; ") : "no term equals a frozen query");

  return rows;
}

/**
 * A6 — recall over the frozen 48.
 *
 * Deliberately NOT part of `acceptance()`, which is per file. A6 is a property of the WHOLE delivery:
 * the frozen queries expect components and blocks alike, so a delivery that describes the 22 blocks
 * perfectly and leaves the 109 components bare cannot reach the target no matter how good it is. The
 * first draft of the request document asked for A6 per file, which made it unreachable by
 * construction; measured that way the best possible blocks-only delivery scores 14 of 48, with 7
 * queries led by a block where a component was expected — an artefact of partial metadata, not a
 * defect in the metadata that is there.
 */
export function acceptanceRecall(canonicalPaths) {
  const bare = buildCorpus();
  const known = new Set(bare.entities.map((e) => e.key));
  const entries = {};
  const sources = [];
  const prefixes = new Set();
  for (const path of canonicalPaths) {
    const adapted = adaptCanonical(path);
    sources.push(`${path.split("/").pop()} (${adapted.meta.records})`);
    for (const [k, v] of Object.entries(adapted.entries)) {
      if (!known.has(k)) continue;
      entries[k] = v;
      prefixes.add(k.split(":")[0]);
    }
  }
  const r = runEvaluation({ mode: "purpose", corpus: withPurpose(bare, { meta: { source: sources.join(" + "), records: Object.keys(entries).length }, entries }) });

  // SCOPE. A frozen query is in scope for THIS delivery only if every entity it expects lives in a
  // file the delivery covers. Eight of the 48 rows (a1-a4, both languages) expect `iot:` module
  // exports, which neither canonical manifest carries: no metadata delivered into those two files
  // can ever answer them, so counting them against the delivery measures the request's scope, not
  // the metadata's quality. They are named in the detail rather than silently dropped.
  const delivered = new Set(prefixes);
  const scoped = r.rows.filter((row) => [...(row.found ?? []), ...(row.missing ?? [])].every((e) => delivered.has(String(e).split(":")[0])));
  const out = r.rows.filter((row) => !scoped.includes(row));
  const tally = (list) => list.reduce((a, x) => ((a[x.verdict] = (a[x.verdict] || 0) + 1), a), {});
  const t = tally(scoped);
  const answered = t.answered ?? 0;
  const byLang = (l) => scoped.filter((x) => x.lang === l && x.verdict === "answered").length;
  const ok = answered >= 36 && (t.empty ?? 0) === 0 && (t.wrong ?? 0) === 0 && Math.abs(byLang("en") - byLang("ar")) <= 2;
  const outIds = [...new Set(out.map((x) => x.id))].join(",");
  // Name the namespaces that actually caused the exclusion. A hardcoded reason was wrong the moment
  // the delivery was a single file: a blocks-only run excluded 34 rows and blamed `iot:` for rows
  // that in fact expect `component:` entities the run never covered.
  const outNs = [...new Set(out.flatMap((x) => [...(x.found ?? []), ...(x.missing ?? [])].map((e) => String(e).split(":")[0])).filter((n) => !delivered.has(n)))].sort();
  return {
    id: "A6",
    ok,
    detail: `of ${scoped.length} in-scope rows: answered ${answered}, partial ${t.partial ?? 0}, empty ${t.empty ?? 0}, wrong ${t.wrong ?? 0}, en ${byLang("en")} / ar ${byLang("ar")}` +
      (out.length ? ` — ${out.length} rows out of scope (${outIds}: expect ${outNs.map((n) => `${n}:`).join(" / ")} entities, which this delivery does not cover)` : "") +
      ` — over ${sources.join(" + ")}`,
  };
}

const sha256 = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

/** The canonical file with its records bag removed: categoryDefinitions, platformDefinitions, $schema… */
export const outsideBag = (j, bagKey) => Object.fromEntries(Object.entries(j).filter(([k]) => k !== bagKey));

if (process.argv[1] && process.argv[1].endsWith("check-canonical-compat.mjs")) {
  const argv = process.argv;
  const all = (flag) => argv.map((v, n) => (v === flag ? argv[n + 1] : null)).filter(Boolean);
  const canonicalPaths = all("--canonical");
  if (canonicalPaths.length === 0) canonicalPaths.push(`${ROOT}blocks.manifest.json`);
  const b = argv.indexOf("--baseline");
  for (const canonicalPath of canonicalPaths) report(canonicalPath);
  if (b > -1) {
    const baselinePath = argv[b + 1];
    console.log(`\n## acceptance, against ${baselinePath}\n`);
    const asFiles = all("--as");
    const rows = [];
    canonicalPaths.forEach((canonicalPath, n) => {
      if (canonicalPaths.length > 1) console.log(`   -- ${canonicalPath.split("/").pop()}`);
      for (const r of acceptance({ canonicalPath, baselinePath, asFile: asFiles[n] ?? null })) {
        console.log(`   ${r.ok ? "PASS" : "FAIL"}  ${r.id}  ${r.detail}`);
        rows.push(r);
      }
    });
    const recall = acceptanceRecall(canonicalPaths);
    console.log(`   ${recall.ok ? "PASS" : "FAIL"}  ${recall.id}  ${recall.detail}`);
    rows.push(recall);
    const failed = rows.filter((r) => !r.ok);
    console.log(`\n   ${rows.length - failed.length}/${rows.length} checks passed`);
    if (failed.length) process.exitCode = 1;
  }
}
