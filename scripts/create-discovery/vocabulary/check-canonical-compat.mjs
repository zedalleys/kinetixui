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
    // Two recognised shapes: the vocabulary's own (purpose + terms, per language), and a plain
    // description string. Anything else contributes no text and is reported as carrying none.
    const perLang = (lang) => {
      const v = r[lang] ?? (lang === "en" ? r : undefined);
      const purpose = v?.purpose ?? (lang === "en" ? r.description ?? r.$description : undefined);
      const terms = v?.terms ?? r.terms ?? r.synonyms ?? [];
      return { purpose: purpose ?? "", terms: Array.isArray(terms) ? terms : [] };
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
export function acceptance({ canonicalPath, baselinePath, allowedNewFields = ["purpose", "terms"] }) {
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
  const baselined = Object.entries(base.records).filter(([, r]) => r.file.endsWith(canonicalPath.split("/").pop()));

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

  // A4 — the file's top-level shape is unchanged
  const expectedTop = base.files[Object.keys(base.files).find((f) => canonicalPath.endsWith(f))]?.topLevelKeys;
  const sameTop = expectedTop ? JSON.stringify(Object.keys(j)) === JSON.stringify(expectedTop) : null;
  add("A4", sameTop === true, expectedTop ? (sameTop ? "top-level keys unchanged" : `now ${Object.keys(j).join(",")}, was ${expectedTop.join(",")}`) : "no baseline for this file");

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

  // A6 — recall
  const bare = buildCorpus();
  const known = new Set(bare.entities.map((e) => e.key));
  const adapted = adaptCanonical(canonicalPath);
  const entries = Object.fromEntries(Object.keys(adapted.entries).filter((k) => known.has(k)).map((k) => [k, adapted.entries[k]]));
  const r = runEvaluation({ mode: "purpose", corpus: withPurpose(bare, { meta: adapted.meta, entries }) });
  const ok = r.overall.answered >= 40 && r.overall.empty === 0 && r.overall.wrong === 0 && Math.abs(r.en.answered - r.ar.answered) <= 2;
  add("A6", ok, `answered ${r.overall.answered}/48, empty ${r.overall.empty}, wrong ${r.overall.wrong}, en ${r.en.answered} / ar ${r.ar.answered}`);

  return rows;
}

const sha256 = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

if (process.argv[1] && process.argv[1].endsWith("check-canonical-compat.mjs")) {
  const i = process.argv.indexOf("--canonical");
  const b = process.argv.indexOf("--baseline");
  const canonicalPath = i > -1 ? process.argv[i + 1] : `${ROOT}blocks.manifest.json`;
  report(canonicalPath);
  if (b > -1) {
    console.log(`\n## acceptance, against ${process.argv[b + 1]}\n`);
    const rows = acceptance({ canonicalPath, baselinePath: process.argv[b + 1] });
    for (const r of rows) console.log(`   ${r.ok ? "PASS" : "FAIL"}  ${r.id}  ${r.detail}`);
    const failed = rows.filter((r) => !r.ok);
    console.log(`\n   ${rows.length - failed.length}/${rows.length} checks passed`);
    if (failed.length) process.exitCode = 1;
  }
}
