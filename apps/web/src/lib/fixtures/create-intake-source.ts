/**
 * The canonical reader behind the Create Studio intake fixture.
 *
 * Every figure the intake surface shows a reader — which industries exist, which of them can carry a
 * page, which capabilities are reachable, which platform can actually deliver a chosen component, and
 * what a chosen requirement would need that does not exist yet — is read HERE, from the repository's
 * own registries, at request time:
 *
 *   discovery-index.json      domains, capabilities, workflows, rows, per-component and per-block reach
 *   components.manifest.json  the 109 catalogue entries, their status and their platform coverage
 *
 * Nothing is hard-coded, because a hard-coded industry list is a second source of truth that drifts,
 * and an intake form that overstates what KinetixUI can build is worse than one that asks fewer
 * questions. The reader NEVER writes, and it is not the generator: no capability contract, schema,
 * exporter or canonical artifact is touched by anything in this file.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Capability, Domain, DomainReach, IntakeRegistry, Platform } from "./create-intake-coverage";

export type { Capability, Coverage, Domain, DomainReach, IntakeRegistry, Platform, Selection } from "./create-intake-coverage";
export { coverageOf } from "./create-intake-coverage";

/** `process.cwd()` is the Next app directory, so the repository root is two levels up. */
const ROOT = path.resolve(process.cwd(), "../..");

const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const titleOf = (id: string) => id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

export async function readIntakeRegistry(): Promise<IntakeRegistry> {
  const [discoveryRaw, manifestRaw] = await Promise.all([
    readFile(path.join(ROOT, "discovery-index.json"), "utf8"),
    readFile(path.join(ROOT, "components.manifest.json"), "utf8"),
  ]);
  const discovery = asRecord(JSON.parse(discoveryRaw));
  const manifest = asRecord(JSON.parse(manifestRaw));

  const components = asRecord(manifest.components);
  const catalogueTotal = Object.keys(components).length;
  const platformDefs = asRecord(manifest.platformDefinitions);
  const covers = new Map<string, number>();
  for (const entry of Object.values(components)) {
    for (const platform of asArray(asRecord(entry).platforms)) {
      const id = asString(platform);
      if (id) covers.set(id, (covers.get(id) ?? 0) + 1);
    }
  }
  const platforms: Platform[] = Object.entries(platformDefs).map(([id, value]) => {
    const def = asRecord(value);
    const distribution = asRecord(def.distribution);
    return {
      id,
      label: asString(def.label) ?? id,
      maturity: asString(def.maturity) ?? "unstated",
      covers: covers.get(id) ?? 0,
      catalogComplete: def.catalogComplete === true,
      published: distribution.published === true,
      packageName: asString(def.package),
    };
  });

  // A domain's reach is counted from the per-component and per-block indexes, which the discovery
  // generator derives from the shipping rows. Counting the rows again here would be a second
  // derivation that could disagree with the registry's own.
  const reachOf = (index: Record<string, unknown>, key: "domains" | "capabilities") => {
    const tally = new Map<string, number>();
    for (const entry of Object.values(index)) {
      for (const id of asArray(asRecord(entry)[key])) {
        const value = asString(id);
        if (value) tally.set(value, (tally.get(value) ?? 0) + 1);
      }
    }
    return tally;
  };
  const componentIndex = asRecord(discovery.components);
  const blockIndex = asRecord(discovery.blocks);
  const componentsByDomain = reachOf(componentIndex, "domains");
  const blocksByDomain = reachOf(blockIndex, "domains");
  const componentsByCapability = reachOf(componentIndex, "capabilities");
  const blocksByCapability = reachOf(blockIndex, "capabilities");

  const workflows = asArray(discovery.workflows).map((value) => {
    const workflow = asRecord(value);
    return {
      id: asString(workflow.id) ?? "unnamed",
      domain: asString(workflow.domain) ?? "unassigned",
      stages: asArray(workflow.stages).length,
    };
  });

  const domains: Domain[] = asArray(discovery.domains).map((value) => {
    const domain = asRecord(value);
    const id = asString(domain.id) ?? "unnamed";
    const publication = asRecord(domain.publication);
    return {
      id,
      title: asString(domain.title) ?? titleOf(id),
      page: domain.page === true,
      // Passed through verbatim. A domain with no page says why in the registry's own words.
      unmet: asArray(publication.unmet).map((entry) => asString(entry) ?? JSON.stringify(entry)),
      workflows: workflows.filter((workflow) => workflow.domain === id).map((workflow) => workflow.id),
      componentCount: componentsByDomain.get(id) ?? 0,
      blockCount: blocksByDomain.get(id) ?? 0,
    };
  });

  const capabilities: Capability[] = asArray(discovery.capabilities).map((value) => {
    const capability = asRecord(value);
    const id = asString(capability.id) ?? "unnamed";
    return {
      id,
      title: asString(capability.title) ?? titleOf(id),
      summary: asString(capability.summary) ?? "",
      componentCount: componentsByCapability.get(id) ?? 0,
      blockCount: blocksByCapability.get(id) ?? 0,
    };
  });

  return { catalogueTotal, platforms, domains, capabilities, workflows };
}

export async function readDomainReach(): Promise<DomainReach> {
  const discovery = asRecord(JSON.parse(await readFile(path.join(ROOT, "discovery-index.json"), "utf8")));
  const reach: DomainReach = {};
  const tally = (index: Record<string, unknown>, field: "components" | "blocks") => {
    for (const entry of Object.values(index)) {
      const record = asRecord(entry);
      for (const capability of asArray(record.capabilities)) {
        for (const domain of asArray(record.domains)) {
          const key = `${asString(capability)}\u0000${asString(domain)}`;
          reach[key] ??= { components: 0, blocks: 0 };
          reach[key][field] += 1;
        }
      }
    }
  };
  tally(asRecord(discovery.components), "components");
  tally(asRecord(discovery.blocks), "blocks");
  return reach;
}
