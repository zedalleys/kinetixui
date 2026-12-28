/**
 * engine.mjs — a pure, dependency-free search and facet engine over the normalised discovery corpus.
 *
 * Pure in the strict sense: no I/O, no clock, no randomness, no module state. `search(corpus, query)` is a
 * function of its two arguments alone, so the same query always returns the same ordering — ranking is a
 * product contract here, not an incidental property of the data's insertion order.
 *
 * Four decisions worth knowing before reading the code:
 *
 * 1. A FACET COUNT IS COMPUTED WITH THE OTHER FACETS APPLIED. The count beside "Commerce" is the number of
 *    results you would get by clicking it, given everything already selected. The alternative — a count over
 *    the whole corpus — is what `/components` ships today: two business chips both read `11` above a grid of
 *    one, because `BUSINESS_COUNT` is memoised on `[facets]` and never narrowed. `countsMatchResults` in the
 *    test suite asserts the property directly for every option of every facet.
 *
 * 2. AN UNKNOWN FACET VALUE MATCHES NOTHING; IT IS NOT IGNORED. Ignoring it silently widens the result set
 *    and the reader cannot tell. Every unknown name or value is also reported in `diagnostics`.
 *
 * 3. A FACET WITH NO CANONICAL SOURCE IS REFUSED BY NAME. `pageType` and `device` are the two a Create
 *    Studio user asks for first; neither exists in any canonical artifact, so the engine returns
 *    `facet-unavailable` with the reason instead of approximating one.
 *
 * 4. EVERY RESULT CARRIES ITS OWN REASONS. `matches` lists the field, the namespace, the value and the
 *    weight behind each contribution, so a reader can see why a payments component surfaced under
 *    agriculture (a shared roadmap row) rather than inferring industry coverage that nobody declared.
 *
 * ## Two query modes (added in M5.53)
 *
 * `mode: "strict"` (the default, and what every M5.52 assertion measures) requires EVERY token to land
 * on some field. It is the right rule for a known-item search: a reader who types two words means both.
 *
 * `mode: "purpose"` is for the query a Create Studio user actually types — a sentence describing what
 * they are building. It drops stopwords, then requires at least half the remaining content tokens to
 * land, and every result reports which of the reader's words it did NOT match. The threshold is a
 * product decision with a cost: a looser rule surfaces more and ranks worse, so the unmatched list is
 * not a nicety, it is how the reader sees the looseness they are being given.
 *
 * A non-empty query that yields no tokens at all is now `impossible`, in both modes. It used to match
 * the whole corpus: `tokenize` kept only `[a-z0-9]`, so every Arabic query produced zero tokens, and a
 * zero-token query trivially matched all 226 entities, ranked by key. The baseline in
 * `evaluation/CRITERIA.md` records 18 of 24 Arabic queries doing exactly that.
 */

import { contentTokens, singularCandidates, tokenizeMultilingual } from "./vocabulary/normalise.mjs";

/** Facets the engine supports, and how a value is read off an entity. Nothing else is filterable. */
export const FACETS = {
  industry: { vocab: "industry", of: (e) => e.business.industry },
  businessFunction: { vocab: "businessFunction", of: (e) => e.business.businessFunction },
  workflow: { vocab: "workflow", of: (e) => e.business.workflow },
  platform: { vocab: "platform", of: (e) => e.platforms },
  platformFamily: { vocab: "platformFamily", of: (e, c) => [...new Set(e.platforms.map((p) => c.platformFamily[p]).filter(Boolean))] },
  kind: { vocab: "kind", of: (e) => [e.kind] },
  componentCategory: { vocab: "componentCategory", of: (e) => (e.category?.ns === "componentCategory" ? [e.category.id] : []) },
  blockCategory: { vocab: "blockCategory", of: (e) => (e.category?.ns === "blockCategory" ? [e.category.id] : []) },
  availability: { vocab: "availability", of: (e) => [e.availability] },
  publishedOn: { vocab: "platform", of: (e) => Object.keys(e.evidence).filter((p) => (e.evidence[p].kinds?.published ?? 0) > 0) },
  accessibilityEvidenceOn: { vocab: "platform", of: (e) => Object.keys(e.evidence).filter((p) => (e.evidence[p].kinds?.accessibility ?? 0) > 0) },
};

/** verification.json's own ordering, lowest first. `evidenceLevelAtLeast` is read against it. */
export const EVIDENCE_LEVELS = ["not-implemented", "source", "build", "headless", "runtime"];

/**
 * The six capability states the product must keep apart, and how each is established. `integrated` is read
 * from the corpus rather than inferred: a candidate that lives only in an open pull request is implemented
 * but NOT integrated, and no amount of local test evidence changes that.
 */
export function capabilityState(entity, platform) {
  const ev = entity.evidence?.[platform];
  return {
    registered: true,
    proposed: entity.availability === "proposed",
    implementedLocally: entity.availability === "implemented",
    integrated: entity.integrated === true,
    published: (ev?.kinds?.published ?? 0) > 0,
    /** A recipe is implemented and documented and has no export; it is never installable. */
    installable: entity.installable === true,
    verifiedPlatformSupport: ev ? ev.level : "not-implemented",
    declaredPlatform: entity.platforms.includes(platform),
  };
}

/**
 * Field weights. `purposeTerm` sits just under `title` because a domain word a team actually types
 * ("gradebook", "سلة الشراء") identifies an entry about as well as its own name does, and better than
 * its category. `purpose` sits with `description` because a sentence matches loosely by nature.
 */
const WEIGHTS = { slug: 6, title: 5, purposeTerm: 5, roadmapRow: 4, description: 3, purpose: 3, category: 2, industry: 2, businessFunction: 2, workflow: 2 };

/**
 * Tokenise. Latin and Arabic both survive; see `vocabulary/normalise.mjs` for the Arabic normalisation
 * and why the definite article is stripped before the hamza fold rather than after.
 */
export const tokenize = (s) => tokenizeMultilingual(s);

/** The searchable text of an entity, per field, with the vocabulary labels resolved. Field order is fixed. */
function fieldsOf(entity, corpus) {
  const label = (v, id) => corpus.vocab[v].find((x) => x.id === id)?.label ?? id;
  const f = [];
  if (entity.slug) f.push({ field: "slug", value: entity.slug });
  f.push({ field: "title", value: entity.title });
  if (entity.roadmap?.row) f.push({ field: "roadmapRow", value: entity.roadmap.row });
  if (entity.description) f.push({ field: "description", value: entity.description });
  // The additive purpose vocabulary, when a corpus carries one. Absent, these fields simply do not
  // exist and the engine behaves exactly as it did before — which is what the vocabulary-free arm of
  // the negative controls re-measures.
  const purpose = corpus.purpose?.entries?.[entity.key];
  for (const lang of ["en", "ar"]) {
    const p = purpose?.[lang];
    if (!p) continue;
    if (p.purpose) f.push({ field: "purpose", value: p.purpose, lang });
    for (const term of p.terms ?? []) f.push({ field: "purposeTerm", value: term, lang });
  }
  if (entity.category) f.push({ field: "category", value: entity.category.id, ns: entity.category.ns });
  for (const id of entity.business.industry) f.push({ field: "industry", value: label("industry", id), ns: "industry", id });
  for (const id of entity.business.businessFunction) f.push({ field: "businessFunction", value: label("businessFunction", id), ns: "businessFunction", id });
  for (const id of entity.business.workflow) f.push({ field: "workflow", value: label("workflow", id), ns: "workflow", id });
  return f;
}

/** Index the corpus once. Throws on a duplicate key: a duplicate result is a data defect, not a UI problem. */
export function indexCorpus(corpus) {
  const seen = new Set();
  const entries = corpus.entities.map((entity) => {
    if (seen.has(entity.key)) throw new Error(`duplicate entity key: ${entity.key}`);
    seen.add(entity.key);
    const fields = fieldsOf(entity, corpus).map((f) => ({ ...f, tokens: tokenize(f.value) }));
    return { entity, fields };
  });
  return { corpus, entries };
}

/**
 * Score an entry against the query tokens.
 *
 * `minCoverage` is how many of the tokens must land. In strict mode it is all of them, which is the
 * right rule when the reader names a thing. In purpose mode it is half, rounded up, because a sentence
 * describing a product carries words no catalogue entry will ever contain ("remotely", "daily"), and
 * requiring those is what made 24 of 24 English purpose queries return nothing at the baseline.
 *
 * The tokens that did NOT land are returned, not discarded. A result that matched 2 of 5 of the
 * reader's words has to be able to say so.
 *
 * `FULL_TERM` is the weight multiplier for a multi-word field value whose every word the query
 * carried. A term the reader only half-matched is weaker evidence: `سجل الجهاز` is **device** log, and
 * a reader asking for an activity log never said device, while `سجل النشاط` is covered in full. The
 * constant is a judgement, so the plateau around it is measured rather than asserted — see
 * `evaluation/M554-RESOLUTION-RULES.md` and the sensitivity test in `test/purpose.mjs`.
 */
const FULL_TERM = 1.5;

/** Does the query cover every word of this field's value? Single-word values are excluded: they are
 * trivially covered, and rewarding them would just rescale every score. */
function fullyCovered(field, queryTokens) {
  return field.tokens.length >= 2 && field.tokens.every((t) => queryTokens.has(t));
}

function keywordMatch(entry, tokens, minCoverage = tokens.length) {
  if (!tokens.length) return { ok: true, score: 0, matches: [], unmatched: [] };
  const queryTokens = new Set(tokens);
  const matches = [];
  const unmatched = [];
  let score = 0;
  for (const token of tokens) {
    let best = null;
    // Three attempts, each looser than the last, and the first that lands wins.
    //
    // `singular` is deliberately an EXACT match on the folded token, not a prefix one. A fold is
    // already a loosening, and compounding it with prefix matching loosens twice: `acces` folds to
    // `acce`, which is a prefix of `accordion`. Measured, and that is why this is not one flat loop.
    const attempts = [
      { kind: "exact", test: (f, t) => f.tokens.includes(t), token },
      { kind: "prefix", test: (f, t) => f.tokens.some((x) => x.startsWith(t)), token },
      ...singularCandidates(token).map((t) => ({ kind: "singular", test: (f, x) => f.tokens.includes(x), token: t })),
    ];
    for (const attempt of attempts) {
      for (const f of entry.fields) {
        if (!attempt.test(f, attempt.token)) continue;
        // A folded match is scored like a prefix, so a reader who typed the name exactly always wins.
        const covered = fullyCovered(f, queryTokens);
        const w = (WEIGHTS[f.field] ?? 1) * (attempt.kind === "exact" ? 2 : 1) * (covered ? FULL_TERM : 1);
        if (!best || w > best.weight) best = { reason: "keyword", token, field: f.field, ns: f.ns, lang: f.lang, value: f.value, kind: attempt.kind, fullTerm: covered, weight: w };
      }
      if (best) break;
    }
    if (!best) {
      unmatched.push(token);
      continue;
    }
    score += best.weight;
    matches.push(best);
  }
  if (matches.length < minCoverage) return { ok: false, score: 0, matches: [], unmatched };
  return { ok: true, score, matches, unmatched };
}

function facetMatch(entry, corpus, facets) {
  const matches = [];
  for (const [name, values] of Object.entries(facets)) {
    if (!values?.length) continue;
    const spec = FACETS[name];
    const have = spec.of(entry.entity, corpus);
    const hit = values.filter((v) => have.includes(v));
    if (!hit.length) return null;
    for (const v of hit) matches.push({ reason: "facet", facet: name, value: v, weight: 0 });
  }
  return matches;
}

function evidenceMatch(entry, rule) {
  if (!rule) return [];
  const ev = entry.entity.evidence?.[rule.platform];
  const level = ev?.level ?? "not-implemented";
  if (EVIDENCE_LEVELS.indexOf(level) < EVIDENCE_LEVELS.indexOf(rule.level)) return null;
  return [{ reason: "evidence", facet: "evidenceLevelAtLeast", value: `${rule.platform}:${level}`, weight: 0 }];
}

/** Normalise and validate a query. Unknown names, unknown values and unavailable facets are all reported. */
export function normaliseQuery(corpus, query = {}) {
  const diagnostics = [];
  const facets = {};
  let impossible = false;

  for (const [name, raw] of Object.entries(query.facets ?? {})) {
    const values = (Array.isArray(raw) ? raw : [raw]).filter((v) => v !== undefined && v !== null && v !== "");
    if (!values.length) continue;
    if (corpus.unavailableFacets?.[name]) {
      diagnostics.push({ code: "facet-unavailable", facet: name, reason: corpus.unavailableFacets[name] });
      impossible = true;
      continue;
    }
    const spec = FACETS[name];
    if (!spec) {
      diagnostics.push({ code: "unknown-facet", facet: name, supported: Object.keys(FACETS) });
      impossible = true;
      continue;
    }
    const known = new Set(corpus.vocab[spec.vocab].map((o) => o.id));
    const good = values.filter((v) => known.has(v));
    for (const v of values.filter((v) => !known.has(v))) diagnostics.push({ code: "unknown-facet-value", facet: name, value: v });
    if (!good.length) {
      // Every value was unknown. Dropping the facet would silently widen the result set, so it stands and matches nothing.
      impossible = true;
      continue;
    }
    facets[name] = [...new Set(good)].sort();
  }

  let evidenceRule = null;
  if (query.evidenceLevelAtLeast) {
    const { platform, level } = query.evidenceLevelAtLeast;
    const knownPlatform = corpus.vocab.platform.some((p) => p.id === platform);
    if (!knownPlatform) {
      diagnostics.push({ code: "unknown-facet-value", facet: "evidenceLevelAtLeast", value: String(platform) });
      impossible = true;
    } else if (!EVIDENCE_LEVELS.includes(level)) {
      diagnostics.push({ code: "unknown-evidence-level", value: String(level), supported: EVIDENCE_LEVELS });
      impossible = true;
    } else evidenceRule = { platform, level };
  }

  const mode = query.mode ?? "strict";
  if (mode !== "strict" && mode !== "purpose") {
    diagnostics.push({ code: "unknown-mode", value: String(mode), supported: ["strict", "purpose"] });
    impossible = true;
  }
  const tokens = mode === "purpose" ? contentTokens(query.q) : tokenize(query.q);
  const hasQueryText = String(query.q ?? "").trim() !== "";
  if (hasQueryText && !tokens.length) {
    // The reader typed something the tokeniser could make nothing of. Treating that as "no query" is
    // what returned the entire corpus for every Arabic query before Arabic tokenised at all; saying so
    // and matching nothing is the honest reading, in both modes.
    diagnostics.push({ code: "query-not-understood", q: String(query.q), mode });
    impossible = true;
  }
  const minCoverage = mode === "purpose" ? Math.max(1, Math.ceil(tokens.length / 2)) : tokens.length;
  return { q: query.q ?? "", mode, tokens, minCoverage, facets, evidenceRule, impossible, diagnostics, limit: query.limit ?? null, offset: query.offset ?? 0 };
}

function matchAll(index, nq, { skipFacet } = {}) {
  const out = [];
  const facets = skipFacet ? Object.fromEntries(Object.entries(nq.facets).filter(([k]) => k !== skipFacet)) : nq.facets;
  for (const entry of index.entries) {
    const kw = keywordMatch(entry, nq.tokens, nq.minCoverage ?? nq.tokens.length);
    if (!kw.ok) continue;
    const fm = facetMatch(entry, index.corpus, facets);
    if (!fm) continue;
    const em = skipFacet === "evidenceLevelAtLeast" ? [] : evidenceMatch(entry, nq.evidenceRule);
    if (!em) continue;
    out.push({ entry, score: kw.score, matches: [...kw.matches, ...fm, ...em], unmatchedTokens: kw.unmatched });
  }
  return out;
}

/**
 * Deterministic order: score descending, then what you can install before what is only proposed, then the
 * unique entity key ascending. The last key is total, so the ordering never depends on corpus order.
 */
const AVAILABILITY_RANK = { implemented: 0, proposed: 1 };
const byRank = (a, b) =>
  b.score - a.score ||
  AVAILABILITY_RANK[a.entry.entity.availability] - AVAILABILITY_RANK[b.entry.entity.availability] ||
  (a.entry.entity.key < b.entry.entity.key ? -1 : a.entry.entity.key > b.entry.entity.key ? 1 : 0);

export function search(corpus, query = {}, prebuilt = null) {
  const index = prebuilt ?? indexCorpus(corpus);
  const nq = normaliseQuery(corpus, query);

  if (nq.impossible) {
    return { total: 0, results: [], facetCounts: emptyCounts(corpus), relaxations: [], diagnostics: nq.diagnostics, query: nq };
  }

  const hits = matchAll(index, nq).sort(byRank);
  const sliced = nq.limit === null ? hits.slice(nq.offset) : hits.slice(nq.offset, nq.offset + nq.limit);

  return {
    total: hits.length,
    results: sliced.map((h) => ({
      key: h.entry.entity.key,
      kind: h.entry.entity.kind,
      slug: h.entry.entity.slug,
      title: h.entry.entity.title,
      availability: h.entry.entity.availability,
      integrated: h.entry.entity.integrated,
      installable: h.entry.entity.installable,
      inCliRegistry: h.entry.entity.inCliRegistry,
      platformNote: h.entry.entity.platformNote,
      platforms: h.entry.entity.platforms,
      category: h.entry.entity.category,
      lifecycle: h.entry.entity.lifecycle,
      roadmap: h.entry.entity.roadmap,
      business: h.entry.entity.business,
      evidence: h.entry.entity.evidence,
      score: h.score,
      matches: h.matches,
      /** The reader's own words this result did not match. Empty in strict mode by construction. */
      unmatchedTokens: h.unmatchedTokens ?? [],
    })),
    facetCounts: facetCounts(index, nq),
    relaxations: hits.length ? [] : relaxations(index, nq),
    diagnostics: nq.diagnostics,
    query: nq,
  };
}

function emptyCounts(corpus) {
  return Object.fromEntries(Object.keys(FACETS).map((name) => [name, corpus.vocab[FACETS[name].vocab].map((o) => ({ ...o, count: 0 }))]));
}

/**
 * For each facet, the number of results the reader is about to get by clicking that option — the count of
 * the selection the click PRODUCES, with every other facet still applied. Because the control toggles, an
 * option already selected reports the count after it is removed.
 *
 * The earlier version counted each option's own population inside a pool that skipped this facet, which is
 * the count a REPLACING control would produce. The control appends (`harness/app.mjs`) and values inside one
 * facet combine with OR, so the two disagree the moment anything in the same facet is already selected: on
 * the committed corpus, with Commerce selected the Finance chip promised 13 and clicking it produced 32.
 * Codex finding 4905635615. The count must model the control that exists, not a different one.
 */
export function facetCounts(index, nq) {
  const out = {};
  for (const [name, spec] of Object.entries(FACETS)) {
    const selected = nq.facets[name] ?? [];
    out[name] = index.corpus.vocab[spec.vocab].map((option) => {
      // Exactly what the checkbox does: remove it if it is checked, add it if it is not.
      const next = selected.includes(option.id)
        ? selected.filter((v) => v !== option.id)
        : [...selected, option.id];
      return { ...option, count: matchAll(index, { ...nq, facets: { ...nq.facets, [name]: next } }).length };
    });
  }
  return out;
}

/** Zero results: which single constraint, dropped, would produce some — ordered by how much it recovers. */
export function relaxations(index, nq) {
  const out = [];
  const active = Object.keys(nq.facets);
  for (const name of active) {
    const n = matchAll(index, nq, { skipFacet: name }).length;
    if (n > 0) out.push({ drop: name, values: nq.facets[name], would: n });
  }
  if (nq.evidenceRule) {
    const n = matchAll(index, nq, { skipFacet: "evidenceLevelAtLeast" }).length;
    if (n > 0) out.push({ drop: "evidenceLevelAtLeast", values: [`${nq.evidenceRule.platform}:${nq.evidenceRule.level}`], would: n });
  }
  if (nq.tokens.length) {
    const n = matchAll(index, { ...nq, tokens: [] }).length;
    if (n > 0) out.push({ drop: "q", values: [nq.q], would: n });
  }
  return out.sort((a, b) => b.would - a.would || (a.drop < b.drop ? -1 : 1));
}

/** One sentence per result explaining the match, for the harness and for a report. No invented coverage. */
export function explain(result, corpus) {
  const label = (v, id) => corpus.vocab[v]?.find((x) => x.id === id)?.label ?? id;
  const parts = [];
  for (const m of result.matches) {
    if (m.reason === "keyword") parts.push(`“${m.token}” ${m.kind === "exact" ? "matches" : "starts"} its ${m.field}${m.value && m.field !== "slug" ? ` (${m.value})` : ""}`);
    else if (m.reason === "facet") parts.push(`${m.facet} = ${label(FACETS[m.facet].vocab, m.value)}`);
    else if (m.reason === "evidence") parts.push(`evidence level ${m.value}`);
  }
  return parts.join("; ");
}
