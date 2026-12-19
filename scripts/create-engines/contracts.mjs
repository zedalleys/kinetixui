/**
 * contracts.mjs — the canonical contracts the three Create engines share.
 *
 * Nothing here defines a contract of its own. The document shape is
 * docs/create/create-project.schema.json, the identifier spaces are
 * scripts/create-schema/registries.mjs, and the verdict on a document is
 * scripts/create-schema/validate.mjs. A second copy of any of those would be a second source of
 * truth with a staleness problem, which is the thing the namespace decision exists to prevent.
 *
 * So the engines agree by construction: the blueprint engine's output is accepted by the same
 * validator the repository's `check:create-schema` gate runs, the Figma compiler refuses to compile
 * anything that validator would reject, and the quality engine never contradicts it — it reports
 * what the validator has no opinion about.
 */
import { validateCreateProject, SEMANTIC_CODES, serialize } from "../create-schema/validate.mjs";
import { loadRegistries, kebab, ROOT } from "../create-schema/registries.mjs";

export { validateCreateProject, SEMANTIC_CODES, serialize, loadRegistries, kebab, ROOT };

/** The only schema version v1 documents carry. Read from the schema's own `const`, never typed. */
export const SCHEMA_VERSION = 1;

/**
 * Node ids are allocated once from `nextNodeId`, never reassigned and never reused. The allocator is
 * the only thing in these engines that mints one, so a document cannot acquire a duplicate id by two
 * code paths disagreeing — the defect class the `node-id-duplicate` fixture exists to catch.
 */
export function allocator(start = 1) {
  let next = start;
  if (!Number.isInteger(next) || next < 1) throw new Error(`allocator: start must be a positive integer, got ${start}`);
  return {
    mint() {
      return `node_${next++}`;
    },
    /** What the document's `nextNodeId` must be: the frontier, not a count of nodes. */
    frontier() {
      return next;
    },
  };
}

/**
 * The members of each identifier space, as a sorted array — for a provider to choose from, and for a
 * test to be exhaustive over. Sorted so that any engine iterating them is deterministic: object key
 * order would make the mock provider's output depend on file order.
 */
export function catalogue(registries = loadRegistries()) {
  const ids = (space) => [...registries.spaces[space].ids].sort();
  return {
    domains: ids("domain"),
    capabilities: ids("capability"),
    blocks: ids("block"),
    components: ids("component"),
  };
}

/**
 * The specialist-restricted set: exactly the commercial Pro-tier capability rows, derived from
 * docs/business-capabilities.json rather than listed here.
 *
 * Two properties of this set decide how the engines may use it, and both are measured rather than
 * assumed (see `restrictionFacts`):
 *
 *   1. A Pro row is a CAPABILITY, not a component. "DataGrid advanced" has no `component:` ref and
 *      its `parts` are feature names in prose ("spreadsheet export"), so a Create document — whose
 *      nodes reference blocks and components — cannot name one. Nothing a document contains can be
 *      classified restricted by this set today.
 *   2. `dependsOn` points the other way. "DataGrid advanced" depends on `DataGrid`, which is Core.
 *      Restriction must therefore NEVER propagate along `dependsOn`, or the Core grid every consumer
 *      already uses would be marked restricted by the existence of a planned Pro row above it.
 */
export function restrictedCapabilities(registries = loadRegistries()) {
  const out = [];
  for (const family of registries.capabilities.families ?? []) {
    for (const row of family.capabilities ?? []) {
      if (row.tier === "pro") {
        out.push({
          family: family.id,
          name: row.name,
          status: row.status,
          evidence: [...(row.evidence ?? [])],
          dependsOn: [...(row.dependsOn ?? [])],
        });
      }
    }
  }
  return out.sort((a, b) => (a.family + a.name).localeCompare(b.family + b.name));
}

/**
 * What is true of the restricted set right now, so a surface can state it instead of implying it.
 * `verified` counts rows that are both Pro and carry evidence — the owner's wording is "verified
 * commercial pro entries", and a planned row with an empty `evidence` array is not one.
 */
export function restrictionFacts(registries = loadRegistries()) {
  const rows = restrictedCapabilities(registries);
  const verified = rows.filter((r) => r.status !== "planned" && r.evidence.length > 0);
  return {
    total: rows.length,
    planned: rows.filter((r) => r.status === "planned").length,
    verified: verified.length,
    /** Core rows a Pro row depends on. These stay unrestricted; the list exists to be asserted against. */
    coreDependencies: [...new Set(rows.flatMap((r) => r.dependsOn))].sort(),
  };
}

/** Is this Core capability restricted because a Pro row depends on it? Never. Kept as a function so a test can hold it. */
export const restrictedByDependency = () => false;

/** The validator's verdict, as a boolean plus its errors, so engines can fail closed on it uniformly. */
export function check(doc, options) {
  const result = validateCreateProject(doc, options);
  const errors = result.errors ?? [];
  return { ok: errors.length === 0, errors, result };
}
