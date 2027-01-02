/**
 * The fixture document is synthetic, so the one thing that can still be wrong about it is a name:
 * a hierarchy that cites a component or block KinetixUI does not have would teach a reader a false
 * identity. These tests bind every slug to the manifests, and bind the findings and export reasons
 * to the nodes they talk about.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { WORKSPACE_FIXTURE, nodesOf, walk } from "./workspace-fixture";

const ROOT = path.resolve(process.cwd(), "../..");
const components: Record<string, { platforms?: string[] }> = JSON.parse(readFileSync(path.join(ROOT, "components.manifest.json"), "utf8")).components;
const blocks: Record<string, unknown> = JSON.parse(readFileSync(path.join(ROOT, "blocks.manifest.json"), "utf8")).blocks;

describe("the workspace fixture document", () => {
  it("cites only component slugs the manifest carries", () => {
    const cited = nodesOf(WORKSPACE_FIXTURE).filter((node) => node.kind === "component");
    expect(cited.length).toBeGreaterThan(0);
    for (const node of cited) {
      expect(node.slug, node.id).toBeTruthy();
      expect(Object.keys(components), `${node.id} cites "${node.slug}"`).toContain(node.slug!);
    }
  });

  it("cites only block slugs the manifest carries", () => {
    for (const node of nodesOf(WORKSPACE_FIXTURE).filter((entry) => entry.kind === "block")) {
      expect(Object.keys(blocks), `${node.id} cites "${node.slug}"`).toContain(node.slug!);
    }
  });

  it("introduces no new public identity: composition nodes carry no slug", () => {
    for (const node of nodesOf(WORKSPACE_FIXTURE)) {
      if (node.kind === "page" || node.kind === "region") expect(node.slug, node.id).toBeNull();
    }
  });

  it("gives every node a unique id, so the tree and the inspector cannot disagree", () => {
    const ids = nodesOf(WORKSPACE_FIXTURE).map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("attaches every finding to a node that exists", () => {
    const ids = new Set(nodesOf(WORKSPACE_FIXTURE).map((node) => node.id));
    expect(WORKSPACE_FIXTURE.findings.length).toBeGreaterThan(0);
    for (const finding of WORKSPACE_FIXTURE.findings) expect(ids.has(finding.node), finding.id).toBe(true);
  });

  it("gives every ineligible export target a reason, and every eligible one none", () => {
    for (const target of WORKSPACE_FIXTURE.exports) {
      if (target.eligible) expect(target.reason, target.id).toBe("");
      else expect(target.reason.length, target.id).toBeGreaterThan(20);
    }
  });

  it("does not claim a published industry page for a domain the registry gives none", () => {
    const discovery = JSON.parse(readFileSync(path.join(ROOT, "discovery-index.json"), "utf8"));
    const domain = discovery.domains.find((entry: { id: string }) => entry.id === WORKSPACE_FIXTURE.domain);
    expect(domain, `${WORKSPACE_FIXTURE.domain} must be a registered domain`).toBeTruthy();
    expect(WORKSPACE_FIXTURE.domainHasPage).toBe(domain.page === true);
  });

  it("keeps the Angular export figure in step with the manifest", () => {
    // The reason string quotes a number. A quoted number that nothing checks is how a document goes
    // stale, so the figure is bound to the manifest here.
    const total = Object.keys(components).length;
    const angular = Object.values<{ platforms?: string[] }>(components).filter((entry) =>
      (entry.platforms ?? []).includes("Angular"),
    ).length;
    const missing = total - angular;
    const reason = WORKSPACE_FIXTURE.exports.find((target) => target.id === "angular")!.reason;
    expect(reason).toContain(`${missing} of the ${total}`);
  });

  it("walk() returns a node exactly once", () => {
    for (const page of WORKSPACE_FIXTURE.pages) {
      const ids = walk(page.root).map((node) => node.id);
      expect(new Set(ids).size, page.id).toBe(ids.length);
    }
  });
});
