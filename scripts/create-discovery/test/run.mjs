/**
 * The discovery engine's acceptance suite.
 *
 *   node --test scripts/create-discovery/test/run.mjs
 *
 * It runs against the FROZEN fixture (`fixtures/corpus.fixture.json`) so a result is reproducible, and
 * against the LIVE corpus for the preservation assertions, so a change to a canonical artifact that drops a
 * catalogue entry or a proposal fails here rather than silently shrinking what a reader can find.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../corpus.mjs";
import { search, indexCorpus, facetCounts, normaliseQuery, capabilityState, FACETS, EVIDENCE_LEVELS, explain } from "../engine.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const fixture = JSON.parse(readFileSync(`${HERE}../fixtures/corpus.fixture.json`, "utf8"));
const index = indexCorpus(fixture);
const find = (r, key) => r.results.find((x) => x.key === key);

/* ------------------------------------------------------------------ preservation (against live artifacts) */

test("the live corpus still carries every catalogue entry, block and proposal", () => {
  const live = buildCorpus();
  const impl = live.entities.filter((e) => e.availability === "implemented");
  assert.equal(impl.filter((e) => e.kind === "component").length + impl.filter((e) => e.kind === "recipe").length, 109, "109 catalogue entries");
  assert.equal(impl.filter((e) => e.kind === "block").length, 22, "22 blocks");
  assert.equal(live.entities.filter((e) => e.availability === "proposed").length, 95, "95 proposal rows (94 planned + 1 not-planned)");
  assert.equal(live.vocab.industry.length, 10, "10 registered domains");
});

test("the fixture matches the live corpus entity-for-entity, field for field", () => {
  // Key-only comparison is not enough: the suite reads the fixture, so an adapter change that gave a
  // proposal a platform would leave every assertion below green while the live answer had quietly changed.
  const live = buildCorpus();
  assert.deepEqual(live.entities, fixture.entities);
  assert.deepEqual(live.vocab, fixture.vocab);
  assert.deepEqual(live.unavailableFacets, fixture.unavailableFacets);
});

/* ------------------------------------------------------------------------------- combined facets, clearing */

test("facets combine with AND across names and OR inside one", () => {
  const web = search(fixture, { facets: { platformFamily: ["web"] } }, index).total;
  const forms = search(fixture, { facets: { componentCategory: ["forms-inputs"] } }, index).total;
  const both = search(fixture, { facets: { platformFamily: ["web"], componentCategory: ["forms-inputs"] } }, index).total;
  assert.ok(both <= Math.min(web, forms), "AND across facets narrows");

  const a = search(fixture, { facets: { industry: ["commerce"] } }, index).total;
  const b = search(fixture, { facets: { industry: ["finance"] } }, index).total;
  const or = search(fixture, { facets: { industry: ["commerce", "finance"] } }, index).total;
  assert.ok(or >= Math.max(a, b) && or <= a + b, "OR inside a facet widens, without double counting");
});

test("clearing every facet returns the whole corpus, and clearing one returns exactly that facet's pool", () => {
  assert.equal(search(fixture, {}, index).total, fixture.entities.length);
  assert.equal(search(fixture, { facets: { industry: [], platform: [] }, q: "" }, index).total, fixture.entities.length);
  const narrow = { industry: ["commerce"], platform: ["Angular"] };
  const cleared = search(fixture, { facets: { ...narrow, platform: [] } }, index);
  assert.equal(cleared.total, search(fixture, { facets: { industry: ["commerce"] } }, index).total);
});

test("a facet count equals the number of results clicking it would give — for every option of every facet", () => {
  // The defect this asserts away: a count taken over the corpus instead of the current pool. Checked from a
  // narrowed state, because a corpus-total count and a correct count agree when nothing is selected.
  //
  // CORRECTED, Codex finding 4905635615. This used to build the clicked query as `[name]: [option.id]`,
  // which REPLACES the facet's values, while the control in `harness/app.mjs` APPENDS and values inside one
  // facet combine with OR. None of the base states below had a value already selected in the facet being
  // counted, so the only case that breaks was the only case never exercised: with Commerce selected the
  // Finance chip promised 13 results and clicking it produced 32. The click is a TOGGLE, so the query it
  // produces is modelled as one here, and the last two base states select inside the counted facet.
  const toggled = (selected, id) => (selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]);
  for (const base of [
    {},
    { facets: { platformFamily: ["web"] } },
    { q: "card" },
    { facets: { availability: ["implemented"] }, q: "a" },
    { facets: { industry: ["commerce"] } },
    { facets: { industry: ["commerce"], platformFamily: ["web"] }, q: "a" },
  ]) {
    const counts = facetCounts(index, normaliseQuery(fixture, base));
    for (const [name] of Object.entries(FACETS)) {
      for (const option of counts[name]) {
        const next = toggled(base.facets?.[name] ?? [], option.id);
        const clicked = search(fixture, { ...base, facets: { ...(base.facets ?? {}), [name]: next } }, index);
        assert.equal(option.count, clicked.total, `${name}=${option.id} from ${JSON.stringify(base)}`);
      }
    }
  }
});

test("the count arm above actually exercises the append case it was added for", () => {
  // Without this, the two new base states could be passing because they change nothing. A count that
  // models an APPENDING control must exceed the option's own population whenever something else in the
  // same facet is already selected, so at least one option has to disagree with the old formula. If this
  // ever stops holding, the corrected arm has gone quiet and is no longer a control.
  const base = { facets: { industry: ["commerce"] } };
  const nq = normaliseQuery(fixture, base);
  const counts = facetCounts(index, nq);
  const widened = counts.industry.filter((option) => {
    if (base.facets.industry.includes(option.id)) return false;
    const alone = search(fixture, { facets: { industry: [option.id] } }, index).total;
    return option.count > alone;
  });
  assert.ok(widened.length > 0, "no option's prospective count widened — the append case is not being tested");
  // And the selected option itself reports the count after it is removed, which is the whole corpus here.
  const selected = counts.industry.find((o) => o.id === "commerce");
  assert.equal(selected.count, search(fixture, { facets: { industry: [] } }, index).total, "unchecking the only value clears the filter");
});

/* ------------------------------------------------------------------------------------------ zero results */

test("zero results name the constraint to drop, largest recovery first", () => {
  const r = search(fixture, { facets: { industry: ["healthcare"], platform: ["Angular"] } }, index);
  assert.equal(r.total, 0);
  assert.deepEqual(r.relaxations.map((x) => x.drop), ["industry", "platform"]);
  assert.ok(r.relaxations[0].would > r.relaxations[1].would);
  for (const x of r.relaxations) assert.ok(x.would > 0, "a suggested relaxation must actually recover results");
});

test("a constraint whose removal still returns nothing is NOT offered as a recovery", () => {
  // Dropping the keyword recovers the industry's proposals; dropping the industry leaves the keyword
  // matching nothing anywhere. Offering both would send the reader to a second empty view.
  const r = search(fixture, { q: "zzzzznotacomponent", facets: { industry: ["healthcare"] } }, index);
  assert.equal(r.total, 0);
  assert.deepEqual(r.relaxations.map((x) => x.drop), ["q"]);
  assert.ok(r.relaxations[0].would > 0);
});

test("healthcare is a registered industry with proposals and nothing implemented, and says so", () => {
  const all = search(fixture, { facets: { industry: ["healthcare"] } }, index);
  assert.ok(all.total > 0, "the industry is registered and reachable");
  assert.equal(all.results.filter((r) => r.availability === "implemented").length, 0);
  assert.ok(all.results.every((r) => r.availability === "proposed" && r.platforms.length === 0));
});

/* ------------------------------------------------------------------------------------ unknown identifiers */

test("an unknown facet value matches nothing and is reported — it is never silently ignored", () => {
  const r = search(fixture, { facets: { industry: ["aerospace"] } }, index);
  assert.equal(r.total, 0);
  assert.deepEqual(r.diagnostics, [{ code: "unknown-facet-value", facet: "industry", value: "aerospace" }]);
  // The widening failure this guards: dropping the bad value would have returned the entire corpus.
  assert.notEqual(r.total, fixture.entities.length);
});

test("one unknown value beside a known one narrows to the known one and still reports the unknown", () => {
  const r = search(fixture, { facets: { industry: ["commerce", "aerospace"] } }, index);
  assert.equal(r.total, search(fixture, { facets: { industry: ["commerce"] } }, index).total);
  assert.equal(r.diagnostics.length, 1);
  assert.equal(r.diagnostics[0].code, "unknown-facet-value");
});

test("an unknown facet name is refused by name", () => {
  const r = search(fixture, { facets: { vertical: ["commerce"] } }, index);
  assert.equal(r.total, 0);
  assert.equal(r.diagnostics[0].code, "unknown-facet");
  assert.ok(r.diagnostics[0].supported.includes("industry"));
});

test("a facet no canonical artifact defines is refused with its reason, not approximated", () => {
  for (const name of ["pageType", "device", "industryMaturity"]) {
    const r = search(fixture, { facets: { [name]: ["anything"] } }, index);
    assert.equal(r.total, 0);
    assert.equal(r.diagnostics[0].code, "facet-unavailable");
    assert.ok(r.diagnostics[0].reason.length > 40, "the refusal carries the reason the reader needs");
  }
  assert.ok(!Object.keys(FACETS).includes("pageType"));
});

test("an unknown slug or free-text nonsense returns nothing rather than a loose match", () => {
  assert.equal(search(fixture, { q: "zzzzznotacomponent" }, index).total, 0);
  assert.equal(search(fixture, { q: "button zzzzznotacomponent" }, index).total, 0, "every token must land");
});

/* ------------------------------------------------------- reusable components reach every relevant industry */

test("a reusable component is discoverable in every industry its roadmap rows reach, with no exclusive home", () => {
  const multi = fixture.entities.filter((e) => e.availability === "implemented" && e.business.industry.length >= 3);
  assert.ok(multi.length >= 5, `${multi.length} implemented entries reach three or more industries`);
  for (const e of multi) {
    for (const ind of e.business.industry) {
      const r = search(fixture, { facets: { industry: [ind] } }, index);
      assert.ok(find(r, e.key), `${e.key} must be findable under ${ind}`);
    }
  }
});

test("the match explanation says WHY an entry reached an industry, so nobody reads it as declared coverage", () => {
  const r = search(fixture, { facets: { industry: ["agriculture"] } }, index);
  assert.ok(r.total > 0);
  for (const res of r.results) {
    assert.ok(res.matches.some((m) => m.reason === "facet" && m.facet === "industry" && m.value === "agriculture"));
    assert.ok(explain(res, fixture).includes("Agriculture"));
  }
});

/* ------------------------------------------------------------------------- category / domain name collisions */

test("`forms` is a block category AND a business capability — the same string, two spaces, no leakage", () => {
  // This is the collision the repository's namespace registry exists for, in its sharpest form: with the
  // registry's kebab ids, `block-category:forms` and `capability:forms` are byte-identical after the colon.
  const blockForms = search(fixture, { facets: { blockCategory: ["forms"] } }, index);
  const capForms = search(fixture, { facets: { businessFunction: ["forms"] } }, index);
  const compForms = search(fixture, { facets: { componentCategory: ["forms-inputs"] } }, index);
  assert.ok(blockForms.total > 0 && capForms.total > 0 && compForms.total > 0);
  assert.ok(blockForms.results.every((r) => r.kind === "block"), "a block category reaches blocks only");
  assert.ok(compForms.results.every((r) => r.category?.ns === "componentCategory"));
  assert.notEqual(blockForms.total, capForms.total, "the two spaces are not one facet wearing two names");
  const blockKeys = new Set(blockForms.results.map((r) => r.key));
  assert.ok(capForms.results.some((r) => !blockKeys.has(r.key)), "the capability reaches entries the category does not");
  // Crossing the spaces must be an unknown value, not a silent hit.
  assert.equal(search(fixture, { facets: { blockCategory: ["forms-inputs"] } }, index).diagnostics[0].code, "unknown-facet-value");
  assert.equal(search(fixture, { facets: { componentCategory: ["forms"] } }, index).diagnostics[0].code, "unknown-facet-value");
});

test("every identifier comes from the repository's own namespace registry, and the gaps are declared", () => {
  // Nothing here invents an id for a space the registry owns; `corpus.mjs` throws if it does. What it CAN
  // do is expose a canonical vocabulary the registry has assigned no prefix to, and it must say which.
  assert.deepEqual(
    Object.entries(fixture.spaces).filter(([, s]) => !s.inCanonicalRegistry).map(([k]) => k).sort(),
    // `iotModuleExport` joins this list in M5.53. It is here, not in the registry, because assigning a
    // canonical prefix to a package export is a metadata decision for the owner of the registry — the
    // request is in the Codex handoff. The pin is what stops a new local space arriving unannounced.
    ["availability", "capabilityRow", "componentCategory", "iotModuleExport", "kind", "platform", "platformFamily", "workflow"],
  );
  assert.equal(fixture.spaces.blockCategory.prefix, "block-category");
  assert.equal(fixture.spaces.domain.prefix, "domain");
  assert.equal(fixture.spaces.capability.prefix, "capability");
});

test("every entity key is namespaced, and no two vocabularies share an id", () => {
  for (const e of fixture.entities) assert.match(e.key, /^(component|block|capability-row|iot):/);
  const ids = Object.entries(fixture.vocab).flatMap(([ns, opts]) => opts.map((o) => `${ns}:${o.id}`));
  assert.equal(new Set(ids).size, ids.length);
});

/* ------------------------------------------------------------------------- unsupported platform, missing evidence */

test("asking for a platform an entry does not declare excludes it; proposals are excluded by every platform", () => {
  const angular = search(fixture, { facets: { platform: ["Angular"] } }, index);
  for (const r of angular.results) assert.ok(r.platforms.includes("Angular"));
  assert.equal(angular.results.filter((r) => r.availability === "proposed").length, 0);
  const declared = fixture.entities.filter((e) => e.platforms.includes("Angular")).length;
  assert.equal(angular.total, declared);
});

test("a platform with no verified evidence of a kind cannot be filtered into existence", () => {
  // verification.json records `visual: 0` on all five platforms and no SwiftUI accessibility evidence.
  const swift = search(fixture, { facets: { accessibilityEvidenceOn: ["SwiftUI"] } }, index);
  assert.equal(swift.total, 0, "no SwiftUI accessibility evidence exists, so the facet yields nothing");
  const react = search(fixture, { facets: { accessibilityEvidenceOn: ["React"] } }, index);
  assert.ok(react.total > 0);
  for (const r of react.results) assert.ok((r.evidence.React?.kinds?.accessibility ?? 0) > 0);
});

test("evidenceLevelAtLeast is read against verification.json's own ladder and never promotes a level", () => {
  const runtime = search(fixture, { evidenceLevelAtLeast: { platform: "Angular", level: "runtime" } }, index);
  for (const r of runtime.results) assert.equal(r.evidence.Angular.level, "runtime");
  const build = search(fixture, { evidenceLevelAtLeast: { platform: "Angular", level: "build" } }, index);
  assert.ok(build.total >= runtime.total);
  assert.equal(search(fixture, { evidenceLevelAtLeast: { platform: "Angular", level: "certified" } }, index).diagnostics[0].code, "unknown-evidence-level");
  assert.deepEqual(EVIDENCE_LEVELS, ["not-implemented", "source", "build", "headless", "runtime"]);
});

test("the six capability states stay apart for one real entry", () => {
  const button = fixture.entities.find((e) => e.key === "component:button");
  const react = capabilityState(button, "React");
  assert.deepEqual(
    { ...react },
    { registered: true, proposed: false, implementedLocally: true, integrated: true, published: true, installable: true, verifiedPlatformSupport: react.verifiedPlatformSupport, declaredPlatform: true },
  );
  const proposal = fixture.entities.find((e) => e.availability === "proposed");
  const p = capabilityState(proposal, "React");
  assert.deepEqual(p, { registered: true, proposed: true, implementedLocally: false, integrated: false, published: false, installable: false, verifiedPlatformSupport: "not-implemented", declaredPlatform: false });
});

test("the one recipe is never offered as installable, and the distribution fact stays separate", () => {
  // Scoped to what is implemented: a PROPOSED row whose delivery is "recipe" is also kind "recipe", and
  // that is correct — it is a proposed composition, not the catalogue's one documented recipe.
  const recipes = fixture.entities.filter((e) => e.kind === "recipe" && e.availability === "implemented");
  assert.deepEqual(recipes.map((e) => e.key), ["component:combobox"]);
  const combobox = recipes[0];
  assert.equal(combobox.availability, "implemented", "it is documented and real");
  assert.equal(combobox.installable, false, "and it has no export on any platform");
  assert.match(combobox.platformNote, /no Combobox export on any platform/);
  assert.deepEqual(combobox.platforms, ["React", "Angular"], "the recipe exists where Command does");
  // `registry: false` is a DIFFERENT fact: avatar-group is a real component that is simply not in the CLI
  // registry. Collapsing the two would either hide a component or offer a recipe as an import.
  const avatarGroup = fixture.entities.find((e) => e.key === "component:avatar-group");
  assert.equal(avatarGroup.installable, true);
  assert.equal(avatarGroup.inCliRegistry, false);
  for (const e of fixture.entities) if (e.installable) assert.notEqual(e.kind, "recipe");
  for (const e of fixture.entities) if (e.availability === "proposed") assert.equal(e.installable, false);
  assert.equal(capabilityState(combobox, "React").installable, false);
});

test("a proposal is never reported as published, platform-supported or integrated", () => {
  for (const e of fixture.entities.filter((x) => x.availability === "proposed")) {
    assert.equal(e.platforms.length, 0);
    assert.equal(e.integrated, false);
    assert.deepEqual(e.evidence, {});
  }
});

test("the eight pro-tier rows carry no restriction and no extra privilege", () => {
  const pro = fixture.entities.filter((e) => e.roadmap?.tier === "pro");
  assert.ok(pro.length > 0);
  const r = search(fixture, {}, index);
  for (const e of pro) assert.ok(r.results.some((x) => x.key === e.key), "a pro row is searchable like any other");
});

/* ------------------------------------------------------------------------- duplicates, determinism, paging */

test("no query can return the same entry twice, however many facets it matches through", () => {
  for (const q of [{}, { facets: { industry: ["commerce", "finance", "travel-booking"] } }, { q: "card" }, { facets: { platform: ["React", "Angular"], businessFunction: ["forms", "transactions"] } }]) {
    const keys = search(fixture, q, index).results.map((r) => r.key);
    assert.equal(new Set(keys).size, keys.length, JSON.stringify(q));
  }
});

test("a duplicate entity key is a build error, not a duplicated result", () => {
  assert.throws(() => indexCorpus({ ...fixture, entities: [...fixture.entities, fixture.entities[0]] }), /duplicate entity key/);
});

test("ranking is deterministic and independent of corpus order", () => {
  const shuffled = { ...fixture, entities: [...fixture.entities].reverse() };
  for (const q of [{ q: "card" }, { q: "table", facets: { platform: ["React"] } }, { facets: { industry: ["iot"] } }]) {
    const a = search(fixture, q, index).results.map((r) => r.key);
    const b = search(shuffled, q).results.map((r) => r.key);
    assert.deepEqual(b, a, JSON.stringify(q));
    assert.deepEqual(search(fixture, q, index).results.map((r) => r.key), a, "repeating a query returns the same order");
  }
});

test("what you can install outranks what is only proposed at the same score", () => {
  const r = search(fixture, { q: "card" }, index);
  const ranks = r.results.map((x) => `${x.score}:${x.availability}`);
  for (let i = 1; i < r.results.length; i++) {
    const p = r.results[i - 1];
    const c = r.results[i];
    if (p.score === c.score && p.availability !== c.availability) assert.equal(p.availability, "implemented", ranks.join(" "));
  }
});

test("paging is a window on one stable order", () => {
  const all = search(fixture, { q: "a" }, index).results.map((r) => r.key);
  const page1 = search(fixture, { q: "a", limit: 10 }, index);
  const page2 = search(fixture, { q: "a", limit: 10, offset: 10 }, index);
  assert.equal(page1.total, all.length, "total is the full count, not the page size");
  assert.deepEqual([...page1.results, ...page2.results].map((r) => r.key), all.slice(0, 20));
});
