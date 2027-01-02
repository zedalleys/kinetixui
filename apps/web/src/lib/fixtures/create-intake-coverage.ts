/**
 * The pure half of the Create Studio intake reader.
 *
 * Split from `create-intake-source.ts` because that module reads the registries with `node:fs`, and
 * the intake surface is interactive: the same coverage function has to run in the browser as the
 * reader changes a choice. Nothing here touches the filesystem, so both sides compute coverage with
 * ONE implementation rather than two that can disagree.
 */
export type Platform = {
  id: string;
  label: string;
  maturity: string;
  /** Catalogue entries this platform ships, out of the catalogue total. */
  covers: number;
  /** Declared complete by the manifest, which is a different claim from `covers === total`. */
  catalogComplete: boolean;
  /** A platform can be stable and still be unpublished. The two are not the same claim. */
  published: boolean;
  packageName: string | null;
};

export type Domain = {
  id: string;
  title: string;
  /** The registry's own `page` flag: whether this domain has a published page today. */
  page: boolean;
  /** Publication criteria the domain does NOT meet, verbatim from the registry. */
  unmet: string[];
  workflows: string[];
  componentCount: number;
  blockCount: number;
};

export type Capability = {
  id: string;
  title: string;
  summary: string;
  componentCount: number;
  blockCount: number;
};

export type IntakeRegistry = {
  catalogueTotal: number;
  platforms: Platform[];
  domains: Domain[];
  capabilities: Capability[];
  workflows: { id: string; domain: string; stages: number }[];
};

/** capability + domain -> how many components and blocks carry both. Built server-side, read on both sides. */
export type DomainReach = Record<string, { components: number; blocks: number }>;

export type Selection = { domain: string | null; capabilities: string[]; platforms: string[] };

export type Coverage = {
  /** Capabilities that are reachable for the chosen industry, with what reaches them. */
  reachable: { capability: Capability; componentCount: number; blockCount: number }[];
  /**
   * Requirements the chosen industry cannot meet. This is the honest half of the form: it names the
   * requirement and what is missing, rather than accepting the request and failing later.
   */
  unsupported: { capability: string; reason: string }[];
  /** Platform caveats for the chosen platforms: catalogue gaps and unpublished packages. */
  platformCaveats: { platform: string; reason: string }[];
  workflows: { id: string; stages: number }[];
};

/**
 * What the chosen industry, requirements and platforms actually reach.
 *
 * A capability is reachable for a domain when at least one component or block carries BOTH that
 * capability and that domain in the discovery index — the same conjunction the index itself records.
 * Anything else is reported as unsupported with the reason, never silently dropped.
 */
export function coverageOf(registry: IntakeRegistry, selection: Selection, reach: DomainReach): Coverage {
  const domain = registry.domains.find((entry) => entry.id === selection.domain) ?? null;
  const reachable: Coverage["reachable"] = [];
  const unsupported: Coverage["unsupported"] = [];

  for (const id of selection.capabilities) {
    const capability = registry.capabilities.find((entry) => entry.id === id);
    if (!capability) {
      unsupported.push({ capability: id, reason: "No such capability exists in the registry." });
      continue;
    }
    if (!domain) {
      unsupported.push({ capability: id, reason: "No industry chosen, so reach cannot be established." });
      continue;
    }
    const pair = reach[`${id}\u0000${domain.id}`] ?? { components: 0, blocks: 0 };
    if (pair.components + pair.blocks === 0) {
      unsupported.push({
        capability: capability.title,
        reason:
          `Nothing in the catalogue carries both "${capability.title}" and ${domain.title}. ` +
          `${capability.componentCount} components and ${capability.blockCount} blocks carry the capability ` +
          `in other industries, so this needs a shipping row, not a new component.`,
      });
      continue;
    }
    reachable.push({ capability, componentCount: pair.components, blockCount: pair.blocks });
  }

  const platformCaveats: Coverage["platformCaveats"] = [];
  for (const id of selection.platforms) {
    const platform = registry.platforms.find((entry) => entry.id === id);
    if (!platform) {
      platformCaveats.push({ platform: id, reason: "No such platform exists in the manifest." });
      continue;
    }
    if (platform.covers < registry.catalogueTotal) {
      platformCaveats.push({
        platform: platform.label,
        reason: `${platform.covers} of ${registry.catalogueTotal} catalogue entries. ${registry.catalogueTotal - platform.covers} are missing on this platform.`,
      });
    }
    if (!platform.published) {
      platformCaveats.push({
        platform: platform.label,
        reason: `${platform.packageName ?? "The package"} is not published, so generated output cannot be installed from a registry.`,
      });
    }
    if (platform.maturity !== "stable") {
      platformCaveats.push({ platform: platform.label, reason: `Maturity is "${platform.maturity}", not stable.` });
    }
  }

  return {
    reachable,
    unsupported,
    platformCaveats,
    workflows: domain ? registry.workflows.filter((w) => w.domain === domain.id).map((w) => ({ id: w.id, stages: w.stages })) : [],
  };
}

