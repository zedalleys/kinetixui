/**
 * corpus.mjs — the READ-ONLY adapter that turns KinetixUI's canonical catalogue artifacts into the one
 * normalised corpus the discovery engine searches.
 *
 *   node scripts/create-discovery/corpus.mjs                  print a provenance + shape summary
 *   node scripts/create-discovery/corpus.mjs --write-fixture   refresh fixtures/corpus.fixture.json
 *
 * It writes nothing into the canonical artifacts and owns no vocabulary of its own: every id, title,
 * category, platform, status and evidence reference below is copied from a file another generator owns.
 * Nothing here invents an industry, a platform or a capability — a value that no canonical file carries is
 * reported ABSENT (see UNAVAILABLE_FACETS) rather than synthesised, because a fabricated facet is
 * indistinguishable from real coverage once it is on screen.
 *
 * Canonical sources, and what each one is authoritative for:
 *
 *   components.manifest.json   component + recipe identity, category, lifecycle status, declared platforms,
 *                              and the platform definitions (family, maturity, package, distribution)
 *   blocks.manifest.json       block identity, title, description, block category (its OWN namespace)
 *   block-parity.json          per-block platform coverage, derived from the real source files
 *   discovery-index.json       business capabilities, registered domains (industries), workflows, roadmap
 *                              rows, and which rows reach which component/block — generated from
 *                              docs/business-capabilities.json by `pnpm gen:capabilities`
 *   verification.json          per-platform, per-kind evidence references and evidence LEVEL
 *
 * `docs/business-capabilities.json` is read for ONE thing the generated index drops: the `tier` and
 * `status` of every roadmap row, so a proposal can be listed as a proposal. Codex owns that file; this
 * adapter never writes it.
 *
 * IDENTIFIERS ARE NOT INVENTED HERE EITHER. The repository already has a namespace registry —
 * `scripts/create-schema/registries.mjs`, decided in `docs/create/IDENTIFIER-NAMESPACES.md` — because
 * `commerce` is a business domain and `Commerce` a block category, and equal names do not imply a mapping.
 * This adapter imports that registry, keys every entity with its canonical prefix (`component:`, `block:`)
 * and spells block categories with the registry's kebab ids, so a discovery filter and a Create document
 * reference the same identifier. `spaces` below records, per vocabulary, whether the registry actually
 * defines a prefix for it — three of them it does not, and that is a finding, not a licence to make one up.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadRegistries, kebab } from "../create-schema/registries.mjs";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const SOURCES = {
  components: "components.manifest.json",
  blocks: "blocks.manifest.json",
  blockParity: "block-parity.json",
  discovery: "discovery-index.json",
  verification: "verification.json",
  capabilities: "docs/business-capabilities.json",
};

/**
 * Facets a Create Studio user would reasonably ask for that NO canonical artifact defines at this commit.
 * The engine refuses them by name instead of guessing, and `reason` is what the harness shows the reader.
 */
export const UNAVAILABLE_FACETS = {
  pageType: "No page-type or page-archetype vocabulary exists in any canonical artifact. Blocks carry a block category, components carry a functional category; neither is a page type, and a derived one would be this adapter's invention.",
  device: "No per-entity device or breakpoint declaration exists. `platformFamily` (web / native, from components.manifest.json platformDefinitions) is the only device-adjacent fact a canonical file carries, and it is offered under that name.",
  industryMaturity: "Registered domains carry no maturity field. A domain's discovery page flag and its own row counts are offered instead; neither is a maturity claim.",
};

const read = (rel) => JSON.parse(readFileSync(`${ROOT}${rel}`, "utf8"));
const sha256 = (rel) => createHash("sha256").update(readFileSync(`${ROOT}${rel}`)).digest("hex");
const uniq = (xs) => [...new Set(xs)].sort();

/**
 * The identifier space behind each vocabulary this adapter exposes. `prefix` is the canonical one when
 * `inCanonicalRegistry` is true; the three that are false have a real canonical vocabulary and NO assigned
 * prefix at this commit, so the prefix used here is local to discovery and must not be stored in a Create
 * document or a canonical file until the registry grants it one.
 */
export const SPACES = {
  domain: { prefix: "domain", source: "docs/business-capabilities.json → discovery.domains", inCanonicalRegistry: true },
  capability: { prefix: "capability", source: "docs/business-capabilities.json → discovery.capabilities", inCanonicalRegistry: true },
  blockCategory: { prefix: "block-category", source: "blocks.manifest.json → categories (kebab, per the registry)", inCanonicalRegistry: true },
  workflow: { prefix: "workflow", source: "docs/business-capabilities.json → discovery.workflows", inCanonicalRegistry: false },
  componentCategory: { prefix: "component-category", source: "components.manifest.json → categoryDefinitions", inCanonicalRegistry: false },
  capabilityRow: { prefix: "capability-row", source: "docs/business-capabilities.json → families[].capabilities[].name", inCanonicalRegistry: false },
  platform: { prefix: "platform", source: "components.manifest.json → platformDefinitions", inCanonicalRegistry: false },
  platformFamily: { prefix: "platform-family", source: "components.manifest.json → platformDefinitions[].family", inCanonicalRegistry: false },
  kind: { prefix: "kind", source: "components.manifest.json → components[].kind, plus blocks and IoT module exports", inCanonicalRegistry: false },
  iotModuleExport: { prefix: "iot", source: "discovery-index.json → domains[].iot, each checked against a module in packages/iot/src/react", inCanonicalRegistry: false },
  availability: { prefix: "availability", source: "derived in this adapter from roadmap status", inCanonicalRegistry: false },
};

/** A namespaced key, always with the canonical prefix where the registry defines one. */
export const nsKey = (space, id) => `${SPACES[space]?.prefix ?? space}:${id}`;

export function buildCorpus() {
  const cm = read(SOURCES.components);
  const bm = read(SOURCES.blocks);
  const bp = read(SOURCES.blockParity);
  const di = read(SOURCES.discovery);
  const ver = read(SOURCES.verification);
  const caps = read(SOURCES.capabilities);
  // The repository's own namespace registry, so every id below is checked against the file that owns it.
  const registries = loadRegistries({ capabilities: caps, blocks: bm, components: cm });

  const platforms = cm.platformDefinitions;
  const platformFamily = Object.fromEntries(Object.entries(platforms).map(([p, d]) => [p, d.family]));

  /* ---- vocabularies, each kept under its own namespace so a filter on one cannot leak into another ---- */
  const vocab = {
    industry: di.domains.map((d) => ({
      id: d.id,
      label: d.title,
      summary: d.summary,
      hasPage: d.page === true,
      rowCounts: d.counts,
    })),
    businessFunction: di.capabilities.map((c) => ({ id: c.id, label: c.title, summary: c.summary })),
    workflow: di.workflows.map((w) => ({ id: w.id, label: w.title, industry: w.domain })),
    platform: Object.keys(platforms).map((p) => ({
      id: p,
      label: platforms[p].label,
      family: platforms[p].family,
      maturity: platforms[p].maturity,
      published: platforms[p].distribution?.published === true,
    })),
    platformFamily: uniq(Object.values(platformFamily)).map((f) => ({ id: f, label: f })),
    componentCategory: Object.keys(cm.categoryDefinitions).map((c) => ({ id: kebab(c.replace(/ & /g, "-")), label: c, rule: cm.categoryDefinitions[c].rule })),
    // The registry spells a block category in kebab (`block-category:commerce`); the manifest spells the
    // label (`Commerce`). The id is the registry's, the label is the manifest's — never the label as an id.
    blockCategory: (bm.categories ?? []).map((c) => ({ id: kebab(c), label: c })),
    kind: [
      { id: "component", label: "Component" },
      { id: "recipe", label: "Recipe" },
      { id: "block", label: "Block" },
    ],
    availability: [
      { id: "implemented", label: "In the catalogue today" },
      { id: "proposed", label: "Proposed — not implemented" },
    ],
  };

  /* ---- roadmap rows: status and tier come from the capability file, reach from the generated index ---- */
  const rowMeta = new Map();
  for (const family of caps.families) {
    for (const row of family.capabilities) {
      rowMeta.set(row.name, {
        name: row.name,
        status: row.status,
        tier: row.tier,
        delivery: row.delivery,
        layer: row.layer,
        family: { id: family.id, title: family.title },
        parts: row.parts ?? [],
      });
    }
  }

  /** industry / businessFunction / workflow reach of a roadmap row, read off the index's own back-references. */
  const rowReach = new Map();
  const addReach = (rows, key, id) => {
    for (const r of rows) {
      const e = rowReach.get(r) ?? { industry: [], businessFunction: [], workflow: [] };
      e[key].push(id);
      rowReach.set(r, e);
    }
  };
  for (const d of di.domains) addReach(d.rows ?? [], "industry", d.id);
  for (const c of di.capabilities) addReach(c.rows ?? [], "businessFunction", c.id);
  for (const w of di.workflows) addReach(w.stages.flatMap((s) => s.rows), "workflow", w.id);

  /* ---- evidence, verbatim from verification.json ---- */
  const componentEvidence = (slug) => {
    const refs = ver.components[slug] ?? {};
    const levels = ver.componentLevels?.[slug] ?? {};
    const out = {};
    for (const p of Object.keys(platforms)) {
      const kinds = refs[p] ?? {};
      out[p] = {
        level: levels[p]?.level ?? "not-implemented",
        kinds: Object.fromEntries(Object.keys(kinds).map((k) => [k, kinds[k].length])),
        environments: {
          interaction: levels[p]?.interaction ?? [],
          accessibility: levels[p]?.accessibility ?? [],
        },
      };
    }
    return out;
  };
  const blockEvidence = (slug) => {
    const entry = ver.blocks?.[slug]?.platforms ?? {};
    const out = {};
    for (const p of Object.keys(platforms)) {
      const e = entry[p];
      out[p] = {
        level: e?.level ?? "not-implemented",
        kinds: Object.fromEntries(["interaction", "accessibility"].filter((k) => e?.[k]?.length).map((k) => [k, e[k].length])),
        environments: {
          interaction: uniq((e?.interaction ?? []).map((r) => r.environment).filter(Boolean)),
          accessibility: uniq((e?.accessibility ?? []).map((r) => r.environment).filter(Boolean)),
        },
        limitations: e?.limitations ?? [],
      };
    }
    return out;
  };

  /* ---- entities ---- */
  const entities = [];

  for (const [slug, c] of Object.entries(cm.components)) {
    const disc = di.components[slug] ?? { capabilities: [], domains: [], workflows: [] };
    const row = disc.roadmapRow ? rowMeta.get(disc.roadmapRow) : undefined;
    entities.push({
      // Both a component and the one recipe are ids of the registry's `component:` space.
      key: nsKey("component", slug),
      kind: c.kind, // "component" | "recipe" — the manifest's own word
      slug,
      title: slug.replace(/(^|-)([a-z])/g, (_, s, ch) => (s ? " " : "") + ch.toUpperCase()).trim(),
      description: "",
      category: { ns: "componentCategory", id: kebab(c.category.replace(/ & /g, "-")), label: c.category },
      lifecycle: c.status, // "stable" | "beta"
      since: c.since ?? null,
      platforms: [...(c.platforms ?? [])],
      availability: "implemented",
      integrated: true,
      /**
       * Three different "you can use this" facts, which must not collapse into one word. `kind: "recipe"` is
       * the manifest's own term for a documented composition with NO export of its own — `combobox` is the
       * only one, and `platform-parity.json` spells it out: "There is no Combobox export on any platform."
       * `registry: false` is a separate distribution fact (not offered by `npx @kinetixui/cli add`), and
       * `avatar-group` is a real component that carries it. A discovery surface that showed either as an
       * ordinary installable entry would be offering something that does not exist to import.
       */
      installable: c.kind !== "recipe",
      inCliRegistry: c.registry !== false,
      platformNote: c.platformNote ?? null,
      roadmap: row ? { row: row.name, status: row.status, tier: row.tier, layer: row.layer, family: row.family } : null,
      business: {
        industry: uniq(disc.domains ?? []),
        businessFunction: uniq(disc.capabilities ?? []),
        workflow: uniq(disc.workflows ?? []),
        buildsToward: disc.buildsToward ?? [],
      },
      evidence: componentEvidence(slug),
    });
  }

  for (const [slug, b] of Object.entries(bm.blocks)) {
    const disc = di.blocks[slug] ?? { capabilities: [], domains: [], workflows: [] };
    entities.push({
      key: nsKey("block", slug),
      kind: "block",
      slug,
      title: b.title,
      description: b.description ?? "",
      category: { ns: "blockCategory", id: kebab(b.category), label: b.category },
      lifecycle: b.status,
      since: null,
      platforms: [...(bp.blocks[slug] ?? [])],
      availability: "implemented",
      integrated: true,
      installable: true,
      inCliRegistry: true,
      platformNote: null,
      roadmap: null,
      business: {
        industry: uniq(disc.domains ?? []),
        businessFunction: uniq(disc.capabilities ?? []),
        workflow: uniq(disc.workflows ?? []),
        buildsToward: [],
      },
      evidence: blockEvidence(slug),
    });
  }

  /**
   * Proposals. A roadmap row that is not `existing`/`partial` has no catalogue entry, so it appears as its
   * OWN entity with `availability: "proposed"` and NO platforms and NO evidence. The engine can therefore
   * answer "what would cover this industry" without ever letting a proposal read as something installable.
   * Every such row is preserved, including the single `not-planned` one, which keeps its own status.
   */
  for (const [name, meta] of rowMeta) {
    if (meta.status === "existing" || meta.status === "partial") continue;
    const reach = rowReach.get(name) ?? { industry: [], businessFunction: [], workflow: [] };
    entities.push({
      key: nsKey("capabilityRow", name),
      kind: meta.delivery === "block" ? "block" : meta.delivery === "recipe" ? "recipe" : "component",
      slug: null,
      title: name,
      description: "",
      category: null,
      lifecycle: null,
      since: null,
      platforms: [],
      availability: "proposed",
      integrated: false,
      installable: false,
      inCliRegistry: false,
      platformNote: null,
      roadmap: { row: name, status: meta.status, tier: meta.tier, layer: meta.layer, family: meta.family, parts: meta.parts },
      business: {
        industry: uniq(reach.industry),
        businessFunction: uniq(reach.businessFunction),
        workflow: uniq(reach.workflow),
        buildsToward: [],
      },
      evidence: {},
    });
  }

  /**
   * IoT module exports, as a FOURTH entity kind beside component, recipe and block.
   *
   * M5.52 Track C measured the gap this closes: `discovery-index.json` gives the `iot` domain
   * `components: []` and `blocks: []` while nine of its twelve capability rows ship, so an industry
   * filter on `iot` surfaced zero installable entries and `telemetry` returned nothing across the whole
   * corpus. The capability exists; it is just not a catalogue entry.
   *
   * Three things make this honest rather than a count inflation:
   *
   * 1. **The names are canonical, not invented here.** Every one comes from a domain's own `iot` list in
   *    `discovery-index.json`, and each is checked against a real module in `packages/iot/src/react/`
   *    below. A name in the index with no module is an error, not a silent skip.
   * 2. **They are a separate kind in a separate space.** `kind: "module-export"`, key `iot:<Export>`.
   *    The 109 catalogue entries and 22 blocks are unchanged and still counted as themselves; the test
   *    suite asserts both numbers against the live manifests.
   * 3. **They claim no verification.** `verification.json` has no entry for a module export, so
   *    `verifiedPlatformSupport` is `not-implemented` for all of them, and the package's own source calls
   *    itself Experimental — which is carried through as `platformNote` rather than dropped.
   *
   * The `iot:` prefix is LOCAL to discovery, like `capability-row:`. Assigning it a canonical space is
   * part of the Codex handoff, not something this adapter may do.
   */
  const iotByDomain = new Map();
  for (const d of di.domains) for (const name of d.iot ?? []) {
    if (!iotByDomain.has(name)) iotByDomain.set(name, []);
    iotByDomain.get(name).push(d.id);
  }
  const iotModuleFiles = new Set(readdirSync(`${ROOT}packages/iot/src/react`).filter((f) => f.endsWith(".tsx") && !f.includes(".test.") && !f.includes(".stories.")));
  const missingModules = [];
  for (const [name, domains] of [...iotByDomain].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const slug = kebab(name);
    if (!iotModuleFiles.has(`${slug}.tsx`)) {
      missingModules.push({ name, expected: `packages/iot/src/react/${slug}.tsx` });
      continue;
    }
    entities.push({
      key: `iot:${name}`,
      kind: "module-export",
      slug,
      title: name,
      description: "",
      category: null,
      lifecycle: "experimental",
      since: null,
      // The package ships React only; there is no SwiftUI, Compose or Flutter IoT package at this commit.
      platforms: ["React"],
      availability: "implemented",
      // Shipped inside a published package rather than integrated into the component catalogue.
      integrated: false,
      installable: true,
      // These are package exports, not CLI-installable catalogue entries; the registry does not list them.
      inCliRegistry: false,
      platformNote: "An export of @kinetixui/iot/react, which its own source marks Experimental: the API may change without a major version. It is not a catalogue component and carries no verification entry.",
      roadmap: null,
      business: {
        industry: uniq(domains),
        businessFunction: [],
        workflow: [],
        buildsToward: [],
      },
      evidence: {},
    });
  }
  if (missingModules.length) throw new Error(`discovery-index.json names IoT exports with no module in packages/iot/src/react: ${JSON.stringify(missingModules)}`);

  entities.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  /* Every id this adapter exposes for a space the canonical registry owns must be a member of it. */
  const unregistered = [];
  const checkSpace = (space, registrySpace, ids) => {
    const known = registries.spaces[registrySpace]?.ids;
    for (const id of ids) if (known && !known.has(id)) unregistered.push({ space, id, registrySpace });
  };
  checkSpace("domain", "domain", vocab.industry.map((o) => o.id));
  checkSpace("capability", "capability", vocab.businessFunction.map((o) => o.id));
  checkSpace("blockCategory", "block-category", vocab.blockCategory.map((o) => o.id));
  checkSpace("block", "block", entities.filter((e) => e.kind === "block" && e.slug).map((e) => e.slug));
  // A module export's slug lives in the local `iot:` space, not the component space, so it is excluded
  // here on purpose: checking it against components.manifest.json would reject every one of them.
  checkSpace("component", "component", entities.filter((e) => e.slug && e.kind !== "block" && e.kind !== "module-export").map((e) => e.slug));
  if (unregistered.length) throw new Error(`identifier not in the canonical registry: ${JSON.stringify(unregistered)}`);

  return {
    provenance: {
      generator: "scripts/create-discovery/corpus.mjs",
      sources: Object.fromEntries(Object.entries(SOURCES).map(([k, rel]) => [k, { path: rel, sha256: sha256(rel) }])),
    },
    spaces: SPACES,
    platformFamily,
    unavailableFacets: UNAVAILABLE_FACETS,
    vocab,
    entities,
  };
}

/* ------------------------------------------------------------------------------------------------ CLI */
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const corpus = buildCorpus();
  if (process.argv.includes("--write-fixture")) {
    const out = `${ROOT}scripts/create-discovery/fixtures/corpus.fixture.json`;
    writeFileSync(out, JSON.stringify(corpus, null, 2) + "\n");
    console.log(`wrote ${out}`);
  }
  const by = (p) => corpus.entities.filter(p).length;
  console.log("entities", corpus.entities.length);
  console.log("  implemented", by((e) => e.availability === "implemented"), "(component", by((e) => e.availability === "implemented" && e.kind === "component"), "recipe", by((e) => e.availability === "implemented" && e.kind === "recipe"), "block", by((e) => e.availability === "implemented" && e.kind === "block") + ")");
  console.log("  proposed   ", by((e) => e.availability === "proposed"));
  console.log("vocab", Object.fromEntries(Object.entries(corpus.vocab).map(([k, v]) => [k, v.length])));
  for (const [k, v] of Object.entries(corpus.provenance.sources)) console.log("src", k, v.path, v.sha256.slice(0, 12));
}
