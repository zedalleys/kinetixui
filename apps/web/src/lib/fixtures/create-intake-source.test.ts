/**
 * These tests assert the READER's properties, not the registry's contents, so a new industry or a
 * widened platform does not make them wrong. The exceptions are the three figures the brief requires
 * to be truthful on screen — the catalogue total, the per-platform coverage, and the fact that the
 * native packages are unpublished — which are asserted against the manifest itself rather than
 * against a number typed here.
 */
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { coverageOf, readDomainReach, readIntakeRegistry } from "./create-intake-source";

const ROOT = path.resolve(process.cwd(), "../..");
const registry = await readIntakeRegistry();
const reach = await readDomainReach();

describe("readIntakeRegistry", () => {
  it("reads the catalogue total from the manifest rather than carrying its own", async () => {
    const manifest = JSON.parse(await readFile(path.join(ROOT, "components.manifest.json"), "utf8"));
    expect(registry.catalogueTotal).toBe(Object.keys(manifest.components).length);
  });

  it("reports every platform in the manifest, with no platform invented", async () => {
    const manifest = JSON.parse(await readFile(path.join(ROOT, "components.manifest.json"), "utf8"));
    expect(registry.platforms.map((p) => p.id).sort()).toEqual(Object.keys(manifest.platformDefinitions).sort());
  });

  it("counts each platform's coverage from the entries themselves", async () => {
    const manifest = JSON.parse(await readFile(path.join(ROOT, "components.manifest.json"), "utf8"));
    for (const platform of registry.platforms) {
      const counted = Object.values<{ platforms?: string[] }>(manifest.components).filter((entry) =>
        (entry.platforms ?? []).includes(platform.id),
      ).length;
      expect(platform.covers, platform.id).toBe(counted);
    }
  });

  it("keeps `published` separate from `maturity`, because they are different claims", () => {
    // Measured, not assumed: at least one platform is stable AND unpublished. If that ever stops
    // being true this test should be revisited, not deleted — it is the whole reason the intake
    // surface shows two badges per platform instead of one.
    const stableUnpublished = registry.platforms.filter((p) => p.maturity === "stable" && !p.published);
    expect(stableUnpublished.length).toBeGreaterThan(0);
  });

  it("passes each domain's unmet publication criteria through verbatim", async () => {
    const discovery = JSON.parse(await readFile(path.join(ROOT, "discovery-index.json"), "utf8"));
    for (const domain of registry.domains) {
      const source = discovery.domains.find((d: { id: string }) => d.id === domain.id);
      expect(domain.unmet, domain.id).toEqual(source.publication?.unmet ?? []);
      expect(domain.page, domain.id).toBe(source.page === true);
    }
  });

  it("never claims a page for a domain the registry does not give one", async () => {
    const discovery = JSON.parse(await readFile(path.join(ROOT, "discovery-index.json"), "utf8"));
    const withPage = registry.domains.filter((d) => d.page).map((d) => d.id).sort();
    const expected = discovery.domains.filter((d: { page?: boolean }) => d.page === true).map((d: { id: string }) => d.id).sort();
    expect(withPage).toEqual(expected);
  });

  it("reports every capability with a title and a summary", () => {
    expect(registry.capabilities.length).toBeGreaterThan(0);
    for (const capability of registry.capabilities) {
      expect(capability.title.length, capability.id).toBeGreaterThan(2);
      expect(capability.summary.length, capability.id).toBeGreaterThan(10);
    }
  });

  it("attributes every workflow to a domain that exists", () => {
    const ids = new Set(registry.domains.map((d) => d.id));
    expect(registry.workflows.length).toBeGreaterThan(0);
    for (const workflow of registry.workflows) expect(ids.has(workflow.domain), workflow.id).toBe(true);
  });
});

describe("coverageOf", () => {
  it("reports an unchosen industry as a reason, not as silent success", () => {
    const result = coverageOf(registry, { domain: null, capabilities: ["forms"], platforms: [] }, reach);
    expect(result.reachable).toHaveLength(0);
    expect(result.unsupported).toHaveLength(1);
    expect(result.unsupported[0].reason).toMatch(/No industry chosen/);
  });

  it("names an unknown capability instead of dropping it", () => {
    const result = coverageOf(registry, { domain: "commerce", capabilities: ["teleportation"], platforms: [] }, reach);
    expect(result.unsupported[0]).toEqual({ capability: "teleportation", reason: "No such capability exists in the registry." });
  });

  it("accounts for EVERY requirement asked for: reachable + unsupported loses nothing", () => {
    const all = registry.capabilities.map((c) => c.id);
    for (const domain of registry.domains) {
      const result = coverageOf(registry, { domain: domain.id, capabilities: all, platforms: [] }, reach);
      expect(result.reachable.length + result.unsupported.length, domain.id).toBe(all.length);
    }
  });

  it("calls a capability reachable only when something carries BOTH it and the industry", () => {
    const all = registry.capabilities.map((c) => c.id);
    for (const domain of registry.domains) {
      const result = coverageOf(registry, { domain: domain.id, capabilities: all, platforms: [] }, reach);
      for (const entry of result.reachable) {
        expect(entry.componentCount + entry.blockCount, `${domain.id}/${entry.capability.id}`).toBeGreaterThan(0);
      }
    }
  });

  it("explains an unsupported requirement in terms of a missing ROW, not a missing component", () => {
    // The distinction matters: telling a reader to wait for a new component when the component
    // exists and only the shipping row is missing sends them to the wrong owner.
    const all = registry.capabilities.map((c) => c.id);
    const everyReason = registry.domains.flatMap((domain) =>
      coverageOf(registry, { domain: domain.id, capabilities: all, platforms: [] }, reach).unsupported.map((u) => u.reason),
    );
    const rowReasons = everyReason.filter((reason) => /needs a shipping row/.test(reason));
    expect(rowReasons.length).toBeGreaterThan(0);
  });

  it("raises a caveat for every incomplete or unpublished platform chosen", () => {
    const result = coverageOf(
      registry,
      { domain: "commerce", capabilities: [], platforms: registry.platforms.map((p) => p.id) },
      reach,
    );
    for (const platform of registry.platforms) {
      const mine = result.platformCaveats.filter((c) => c.platform === platform.label);
      const expected =
        (platform.covers < registry.catalogueTotal ? 1 : 0) + (platform.published ? 0 : 1) + (platform.maturity === "stable" ? 0 : 1);
      expect(mine.length, platform.id).toBe(expected);
    }
  });

  it("raises no caveat for a platform that is complete, stable and published", () => {
    const clean = registry.platforms.find((p) => p.covers === registry.catalogueTotal && p.published && p.maturity === "stable");
    expect(clean, "the manifest should still carry at least one fully shipped platform").toBeTruthy();
    const result = coverageOf(registry, { domain: "commerce", capabilities: [], platforms: [clean!.id] }, reach);
    expect(result.platformCaveats).toHaveLength(0);
  });

  it("negative control: a reach map with the pair removed reports the capability as unsupported", () => {
    const all = registry.capabilities.map((c) => c.id);
    const before = coverageOf(registry, { domain: "commerce", capabilities: all, platforms: [] }, reach);
    expect(before.reachable.length).toBeGreaterThan(0);
    // Strip every commerce pair. If the function were reading the capability's own totals rather than
    // the conjunction, this would change nothing — which is exactly the mistake being guarded against.
    const stripped = Object.fromEntries(Object.entries(reach).filter(([key]) => !key.endsWith("\u0000commerce")));
    const after = coverageOf(registry, { domain: "commerce", capabilities: all, platforms: [] }, stripped);
    expect(after.reachable).toHaveLength(0);
    expect(after.unsupported).toHaveLength(all.length);
  });
});
