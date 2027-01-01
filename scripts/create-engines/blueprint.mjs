/**
 * blueprint.mjs — the AI blueprint engine, and the deterministic mock provider it ships with.
 *
 * The engine turns a brief into a Create v1 project document. It does NOT trust the provider: a
 * provider proposes references and prose, and the engine resolves every reference against the
 * canonical registries, mints every node id itself, and runs the repository's own validator before
 * returning. A document that would not pass `check:create-schema` is never returned — it throws,
 * naming the codes. Fail closed, because a blueprint that half-validates is worse than none: it
 * would be stored, and the gate would then fail on someone else's commit.
 *
 * No network. The provider interface exists so a real model can be swapped in behind it, and the
 * mock here is seeded rather than random so two runs of the same brief are byte-identical — which is
 * what makes the output testable at all, and what lets a reviewer diff two blueprints and see the
 * brief's effect rather than a sampler's.
 */
import { SCHEMA_VERSION, allocator, catalogue, check, kebab, loadRegistries } from "./contracts.mjs";

/** PascalCase from a manifest's kebab slug. Exact for all 109 components today; a test holds that. */
export const pascal = (slug) => slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");

/** FNV-1a, 32-bit. A hash, not a cipher: it exists to make a choice reproducible. */
export function hash32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** xorshift32. Seeded, so a brief and a seed always produce the same blueprint. */
export function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 0x100000000;
  };
}

/** The words a brief contributes to matching: lowercase, 3+ letters, de-duplicated, order kept. */
export const words = (brief) => [...new Set(String(brief).toLowerCase().match(/[a-z]{3,}/g) ?? [])];

/**
 * What the engine requires of any provider, mock or real. Stated as a contract rather than a type so
 * the check runs at the boundary where a real provider would be plugged in.
 */
export const PROVIDER_CONTRACT = {
  id: "string — a stable name for this provider, recorded in provenance",
  model: "string — what produced the proposal, recorded per node",
  propose: "({ brief, catalogue }) => { domain, name, pages: [{ name, sections: [{ kind, ref, props }] }] }",
};

export function assertProvider(provider) {
  for (const key of ["id", "model", "propose"]) {
    if (!provider || provider[key] === undefined) {
      throw new Error(`blueprint: provider is missing "${key}". Contract: ${JSON.stringify(PROVIDER_CONTRACT)}`);
    }
  }
  if (typeof provider.propose !== "function") throw new Error("blueprint: provider.propose must be a function");
}

/**
 * The deterministic mock provider.
 *
 * It scores each candidate reference by how many of the brief's words appear in it, breaks ties with
 * the seeded generator, and takes the top few. That is not intelligence and is not presented as any:
 * it is a stand-in whose job is to exercise the engine's resolution, id allocation and validation
 * with proposals that vary by brief. `model` says `mock` for exactly that reason, and it reaches the
 * document's provenance, so a stored blueprint always says what produced it.
 */
export function mockProvider({ seed = 1, pageCount = 2, sectionsPerPage = 3 } = {}) {
  return {
    id: "mock-deterministic",
    model: "mock-deterministic/1",
    propose({ brief, catalogue: cat }) {
      const terms = words(brief);
      // Word-level matching, not substring. `"developer-platforms".includes("for")` is true, so a
      // substring scorer ties an unrelated domain with the one the brief actually names — and the
      // seeded tiebreak then decides, which looks deterministic while being arbitrary. Scoring whole
      // words first, and only falling back to a substring as a weaker signal, makes the choice
      // defensible as well as reproducible.
      const score = (id) => {
        const parts = id.split("-");
        let n = 0;
        for (const w of terms) {
          if (parts.includes(w)) n += 2;
          else if (parts.some((part) => part.length >= 4 && (part.startsWith(w) || w.startsWith(part)))) n += 1;
        }
        return n;
      };
      const next = rng(hash32(`${brief}|${seed}`));
      const ranked = (ids) =>
        ids
          .map((id) => ({ id, s: score(id), j: next() }))
          .sort((a, b) => b.s - a.s || a.j - b.j || a.id.localeCompare(b.id))
          .map((r) => r.id);

      const domain = ranked(cat.domains)[0];
      const blocks = ranked(cat.blocks);
      const pages = [];
      for (let p = 0; p < pageCount; p += 1) {
        const sections = [];
        for (let s = 0; s < sectionsPerPage; s += 1) {
          const ref = blocks[(p * sectionsPerPage + s) % blocks.length];
          sections.push({ kind: "block", ref: `block:${ref}`, props: { caption: titleise(ref) } });
        }
        pages.push({ name: p === 0 ? "Home" : titleise(blocks[p % blocks.length]), sections });
      }
      return { domain: `domain:${domain}`, name: titleise(terms[0] ?? "project"), pages };
    },
  };
}

const titleise = (slug) => {
  const text = String(slug).replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** `/` for the first page, `/slug` after, de-duplicated — `duplicate-route` is a validator rejection. */
function routesFor(names) {
  const taken = new Set();
  return names.map((name, i) => {
    if (i === 0) {
      taken.add("/");
      return "/";
    }
    const base = kebab(String(name)).replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || `page-${i}`;
    let route = `/${base}`;
    let n = 2;
    while (taken.has(route)) route = `/${base}-${n++}`;
    taken.add(route);
    return route;
  });
}

/**
 * `page_home` for the first page, `page_<slug>` after. De-duplicated separately from the routes: the
 * first page is `/` whatever its name, so a later "Home" has a route of its own but wants the same id.
 */
function pageIdsFor(routes) {
  const taken = new Set();
  return routes.map((route, i) => {
    const base = i === 0 ? "page_home" : `page_${route.slice(1).replace(/[^a-z0-9_-]/g, "-")}`;
    let id = base;
    let n = 2;
    while (taken.has(id)) id = `${base}-${n++}`;
    taken.add(id);
    return id;
  });
}

/**
 * Build a validated Create v1 document from a brief.
 *
 * @param {object} args
 * @param {string} args.brief            what the project is for, in the author's words
 * @param {object} [args.provider]       defaults to the deterministic mock
 * @param {string} [args.preset]         a KX1_ design-system preset; the fixtures' own by default
 * @param {string} [args.now]            ISO timestamp for provenance; required to be explicit so output is reproducible
 * @returns {{ doc: object, provenanceCount: number }}
 */
export function buildBlueprint({
  brief,
  provider = mockProvider(),
  preset = "KX1_eyJ2IjoxfQ",
  now = "2026-12-01T00:00:00Z",
  registries = loadRegistries(),
  requestId = undefined,
} = {}) {
  if (typeof brief !== "string" || !brief.trim()) throw new Error("blueprint: brief must be a non-empty string");
  assertProvider(provider);

  const cat = catalogue(registries);
  const proposal = provider.propose({ brief, catalogue: cat });
  const reqId = requestId ?? `req_${hash32(`${provider.id}|${brief}|${now}`).toString(16)}`;

  // Resolve before building. A proposal naming something the registries do not know is an error
  // worth reading, not a node to drop: dropping it would produce a valid document that silently
  // isn't what was asked for.
  const domainId = String(proposal.domain ?? "").replace(/^domain:/, "");
  if (!registries.spaces.domain.ids.has(domainId)) {
    throw new Error(
      `blueprint: provider proposed an unknown domain ${JSON.stringify(proposal.domain)}. Known: ${cat.domains.join(", ")}`,
    );
  }
  for (const page of proposal.pages ?? []) {
    for (const section of page.sections ?? []) {
      const [space, id] = String(section.ref ?? "").split(":");
      if (space === "block") {
        if (!registries.spaces.block.ids.has(id)) throw new Error(`blueprint: unknown block ref ${section.ref}`);
      } else if (space === "component") {
        if (!registries.spaces.component.ids.has(kebab(id))) throw new Error(`blueprint: unknown component ref ${section.ref}`);
      } else {
        throw new Error(`blueprint: a section ref must be block: or component:, got ${JSON.stringify(section.ref)}`);
      }
    }
  }

  const ids = allocator(1);
  const provenance = {};
  const names = (proposal.pages ?? []).map((p) => p.name);
  const routes = routesFor(names);
  const pageIds = pageIdsFor(routes);
  const record = (nodeId) => {
    provenance[nodeId] = { by: "ai", model: provider.model, requestId: reqId, at: now };
  };

  const pages = (proposal.pages ?? []).map((page, i) => {
    const rootId = ids.mint();
    record(rootId);
    const children = (page.sections ?? []).map((section) => {
      const nodeId = ids.mint();
      record(nodeId);
      const [space, id] = String(section.ref).split(":");
      const ref = space === "component" ? `component:${pascal(kebab(id))}` : `block:${id}`;
      const node = { id: nodeId, kind: space, ref };
      if (section.props && Object.keys(section.props).length) node.props = { ...section.props };
      return node;
    });
    return {
      id: pageIds[i],
      name: String(page.name ?? `Page ${i + 1}`),
      route: routes[i],
      root: { id: rootId, kind: "slot", name: "page", children },
    };
  });

  const doc = {
    schemaVersion: SCHEMA_VERSION,
    id: `proj_${hash32(`${brief}|${provider.id}`).toString(16).padStart(8, "0")}${hash32(brief).toString(16).padStart(8, "0")}`.slice(0, 29),
    name: String(proposal.name ?? "Untitled").slice(0, 120),
    domain: `domain:${domainId}`,
    designSystem: { preset },
    pages,
    nextNodeId: ids.frontier(),
    provenance,
  };

  const verdict = check(doc, { registries });
  if (!verdict.ok) {
    const codes = verdict.errors.map((e) => e.code ?? e.message ?? String(e)).join(", ");
    throw new Error(`blueprint: refusing to return a document the canonical validator rejects (${codes})`);
  }
  return { doc, provenanceCount: Object.keys(provenance).length, requestId: reqId };
}
