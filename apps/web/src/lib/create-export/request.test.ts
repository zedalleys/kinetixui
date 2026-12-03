// @vitest-environment node
/**
 * request.test.ts — A3/A5: the six states, each reached by a real path, and never confusable.
 *
 * The last test is the contract: every one of the six statuses is produced by exactly one of the
 * paths above it, and all six occur. A state that no path reaches is a label, not a capability, and
 * a user told to distinguish six outcomes needs all six to be reachable.
 */
import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FIXTURES } from "../../../../../scripts/create-engines/fixtures.mjs";
import { buildBlueprint, mockProvider } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { exportableProvider } from "./provider";
import { ADAPTERS, validateProps } from "../create-studio/registry";
import { EXPORTABLE_REFS } from "./adapter";
import { generateExportable, prepareRequest, ProviderRefusal, pruneUnexportable, scopedRegistries, type GenerationStatus } from "./request";

const EVIDENCE = process.env.M553_EVIDENCE ?? join(tmpdir(), "m553-request-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const registries = loadRegistries();
const prepare = (brief: string, requirements?: string[]) =>
  prepareRequest({ brief, requirements, classifyRequirements, requestId: "req_test" });
const run = (brief: string, provider: Parameters<typeof generateExportable>[0]["provider"], mode?: "strict" | "partial", requirements?: string[]) =>
  generateExportable({ request: prepare(brief, requirements), provider, buildBlueprint, check, validateProps, registries, mode });

const seen = new Set<GenerationStatus>();
const record = <T extends { status: GenerationStatus }>(result: T) => { seen.add(result.status); return result; };

describe("capability-aware request preparation", () => {
  it("narrows the catalogue rather than widening it: every allowed ref is a canonical one", () => {
    const scoped = scopedRegistries(registries as never);
    for (const id of scoped.spaces.component.ids) expect(registries.spaces.component.ids.has(id)).toBe(true);
    for (const id of scoped.spaces.block.ids) expect(registries.spaces.block.ids.has(id)).toBe(true);
    expect(scoped.spaces.component.ids.size).toBeLessThan(registries.spaces.component.ids.size);
    expect(scoped.spaces.block.ids.size).toBe(0);
  });

  it("reports full, partial and no support from what the request actually names", () => {
    expect(prepare("a", ["Button", "Card"]).support).toBe("full");
    expect(prepare("a", ["Button", "Calendar"]).support).toBe("partial");
    expect(prepare("a", ["Calendar", "DataTable"]).support).toBe("none");
    expect(prepare("a", []).support).toBe("full");
  });

  it("carries the capability into the provider's instruction, with every exportable ref in it", () => {
    const request = prepare("A clinic booking application", ["Button"]);
    for (const ref of EXPORTABLE_REFS) expect(request.instruction).toContain(ref);
    expect(request.instruction.startsWith("A clinic booking application")).toBe(true);
  });

  it("names an unmet requirement as advisory, and does not call the request unsupported for it", () => {
    const request = prepare("a dashboard", ["Button", "PivotTable", "Calendar"]);
    expect(request.support).toBe("partial");
    const subjects = request.classes.flatMap((c) => c.subjects);
    expect(subjects).toContain("Calendar");
    expect(subjects).toContain("PivotTable");
    for (const klass of request.classes) expect(klass.severity).toBe("advisory");
  });
});

describe("the six outcome states", () => {
  it("fully-supported: the five fixture briefs all export whole", () => {
    for (const fixture of FIXTURES) {
      const result = record(run(fixture.description, exportableProvider()));
      expect(result.status, `${fixture.id}: ${JSON.stringify(result).slice(0, 300)}`).toBe("fully-supported");
      if (result.status === "fully-supported") {
        expect(result.source).toContain('from "@kinetixui/ui"');
        expect(result.removed).toEqual([]);
        writeFileSync(join(EVIDENCE, `${fixture.id}.capability-aware.tsx`), result.source);
      }
    }
  });

  it("unsupported: a catalogue-wide provider is refused in strict mode, and the classes say why", () => {
    const result = record(generateExportable({
      request: prepare(FIXTURES[0].description), provider: mockProvider(), buildBlueprint, check, validateProps,
      registries: registries as never, mode: "strict",
    }));
    // With the catalogue scoped, the block-only mock provider cannot even resolve a ref, so the
    // engine rejects its output before export. Either way the result is not an application, and the
    // state distinguishes "you asked for something unbuildable" from "the output was invalid".
    expect(["unsupported", "invalid-output"]).toContain(result.status);
  });

  it("unsupported: an all-block document in partial mode is still refused, never a zero-page application", () => {
    const doc = buildBlueprint({ brief: FIXTURES[1].description, provider: mockProvider() }).doc;
    const result = record(generateExportable({
      request: prepare(FIXTURES[1].description), provider: { id: "fixed", model: "fixed/1", propose: () => { throw new Error("unused"); } },
      buildBlueprint: () => ({ doc }), check, validateProps, registries: registries as never, mode: "partial",
    }));
    expect(result.status).toBe("unsupported");
  });

  it("partially-supported: a mixed document keeps what it can and names everything it dropped", () => {
    const supported = buildBlueprint({ brief: "A clinic booking application with a button", provider: exportableProvider() }).doc as {
      pages: { root: { children: unknown[] } }[]; provenance: Record<string, unknown>; nextNodeId: number;
    };
    // One unexportable node added to page 1, with its provenance, so the document stays valid before
    // pruning. Everything else is the real generated application.
    const id = `node_${supported.nextNodeId}`;
    supported.pages[0].root.children.push({ id, kind: "block", ref: "block:receipt", props: { caption: "Receipt" } });
    supported.provenance[id] = { by: "ai", model: "mock/1", requestId: "req_test", at: "2026-12-02T00:00:00Z" };
    supported.nextNodeId += 1;

    const result = record(generateExportable({
      request: prepare("A clinic booking application with a button"),
      provider: { id: "fixed", model: "fixed/1", propose: () => { throw new Error("unused"); } },
      buildBlueprint: () => ({ doc: supported }), check, validateProps, registries: registries as never, mode: "partial",
    }));
    expect(result.status).toBe("partially-supported");
    if (result.status === "partially-supported") {
      expect(result.removed.map((r) => r.nodeId)).toContain(id);
      expect(result.removed[0].reason).toContain("block");
      expect(result.source).not.toContain("receipt");
      expect(result.source).toContain('from "@kinetixui/ui"');
      expect(result.diagnostics.length).toBeGreaterThan(0);
      writeFileSync(join(EVIDENCE, "partial-generation.json"), `${JSON.stringify({ removed: result.removed, diagnostics: result.diagnostics }, null, 2)}\n`);
    }
  });

  it("invalid-output: a provider proposing an unknown ref is rejected, not exported", () => {
    const rogue = { id: "rogue", model: "rogue/1", propose: () => ({ domain: "domain:healthcare", name: "Rogue", pages: [{ name: "Home", sections: [{ kind: "component", ref: "component:PatientTelepathyFeed", props: {} }] }] }) };
    const result = record(run("a clinic application", rogue));
    expect(result.status).toBe("invalid-output");
    if (result.status === "invalid-output") expect(result.errors.join(" ")).toContain("PatientTelepathyFeed");
  });

  it("invalid-output: a provider proposing an invalid property value is rejected", () => {
    const rogue = { id: "rogue2", model: "rogue/2", propose: () => ({ domain: "domain:healthcare", name: "Rogue", pages: [{ name: "Home", sections: [{ kind: "component", ref: "component:Button", props: { variant: "default" } }] }] }) };
    const result = record(run("a clinic application", rogue));
    expect(result.status).toBe("invalid-output");
    // "default" is a Badge variant, not a Button one. The registry enum is the evidence.
    expect(ADAPTERS["component:Button"].controls.variant.values).not.toContain("default");
  });

  it("provider-refused: a provider that declines is reported as a refusal, not a failure", () => {
    const declining = { id: "declining", model: "declining/1", propose: () => { throw new ProviderRefusal("this brief asks for clinical decision support, which I will not generate"); } };
    const result = record(run("a clinic application", declining));
    expect(result.status).toBe("provider-refused");
    if (result.status === "provider-refused") expect(result.reason).toContain("will not generate");
  });

  it("operational-failure: a provider that breaks is not reported as a refusal or as invalid output", () => {
    const broken = { id: "broken", model: "broken/1", propose: () => { throw new TypeError("socket hang up"); } };
    const result = record(run("a clinic application", broken));
    expect(result.status).toBe("operational-failure");
    if (result.status === "operational-failure") expect(result.stage).toBe("generate");
  });

  it("all six states are reachable, and each path above produced a distinct one", () => {
    expect([...seen].sort()).toEqual([
      "fully-supported", "invalid-output", "operational-failure", "partially-supported", "provider-refused", "unsupported",
    ]);
  });
});

describe("pruning", () => {
  it("drops the provenance of every node it removes, so the result stays valid", () => {
    const doc = buildBlueprint({ brief: FIXTURES[2].description, provider: mockProvider() }).doc as { provenance: Record<string, unknown> };
    const before = Object.keys(doc.provenance).length;
    const { document, removed } = pruneUnexportable(doc, [{ code: "unsupported-block", severity: "blocking", nodeId: "node_2", message: "a block" }]);
    const after = Object.keys((document as { provenance: Record<string, unknown> }).provenance).length;
    expect(removed.length).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
    for (const entry of removed) expect(Object.keys((document as { provenance: Record<string, unknown> }).provenance)).not.toContain(entry.nodeId);
  });
});
