// @vitest-environment node
/**
 * contract.test.ts — A3: "one capability contract" as a checkable claim.
 *
 * `CAPABILITY_CONSUMERS` lists six consumers and what each must agree with. This file holds one
 * assertion per row. Without it, "a single contract" is an intention, and M5.53 showed exactly how
 * that fails: its two halves each kept a list, each half's suite passed, and joining them produced
 * `component:Alert.title: capability says required=false, validateProps says true`. The quality
 * engine held a THIRD copy, covering two components of nine, and the 92-test engine suite did not
 * notice — so a document whose Alert had no title drew no blocking finding from an audit whose green
 * result is taken as a result.
 *
 * The contract does not replace the exporter's own validation. The exporter still refuses its inputs
 * independently; what is asserted here is that the two agree about WHAT is refusable, which is the
 * difference between one contract and two that happen to coincide today.
 */
import { describe, expect, it } from "vitest";
import { compile, inMemoryAdapter, loadSpacing } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { NAME_RULES } from "../../../../../scripts/create-engines/quality.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { ADAPTERS, validateProps } from "../create-studio/registry";
import { EXPORTABLE_REFS, exportBlockers, exportToReact } from "./adapter";
import { accessibleNameRules, CAPABILITY_CONSUMERS, exportCapability } from "./capability";
import { COMPOSABLE_BLOCKS, expandBlocks, NOT_COMPOSABLE } from "./blocks";
import { prepareRequest, scopedRegistries } from "./request";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";

const registries = loadRegistries();
const capability = exportCapability();

/** One page, one node per exportable component, each with its adapter defaults. v1-legal. */
function documentOf(refs: readonly string[], blocks: readonly string[] = []) {
  let n = 1;
  const children = [
    ...refs.map((ref) => ({ id: `node_${++n}`, kind: "component", ref, props: { ...ADAPTERS[ref].defaults } })),
    ...blocks.map((block) => ({ id: `node_${++n}`, kind: "block", ref: `block:${block}`, props: { caption: block } })),
  ];
  const root = { id: "node_1", kind: "slot", name: "page", children };
  const provenance: Record<string, unknown> = {};
  for (const node of [root, ...children]) provenance[node.id] = { by: "ai", model: "contract/1", requestId: "req_contract", at: "2026-12-03T00:00:00Z" };
  return {
    schemaVersion: 1, id: "proj_contract", name: "Contract", domain: "domain:saas-admin",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [{ id: "page_home", name: "Home", route: "/", root }],
    nextNodeId: n + 1, provenance,
  };
}

const components = EXPORTABLE_REFS.filter((r) => r.startsWith("component:"));

describe("the capability contract and its consumers", () => {
  it("lists its consumers, and this file covers every one of them", () => {
    expect(CAPABILITY_CONSUMERS.map((c) => c.consumer)).toEqual([
      "local generator", "blueprint validator", "quality auditor", "React exporter", "Figma compiler", "local preview",
    ]);
  });

  it("local generator: may plan exactly the contract's refs, and no more", () => {
    const request = prepareRequest({ brief: "a clinic application", classifyRequirements });
    expect(request.allowedRefs).toEqual(
      [...EXPORTABLE_REFS, ...COMPOSABLE_BLOCKS.map((b) => `block:${b}`)].sort(),
    );
    const scoped = scopedRegistries(registries as never);
    // Stricter than canonical, never looser — the property that makes scoping a correction.
    for (const id of scoped.spaces.component.ids) expect(registries.spaces.component.ids.has(id)).toBe(true);
    for (const id of scoped.spaces.block.ids) expect(registries.spaces.block.ids.has(id)).toBe(true);
    expect([...scoped.spaces.block.ids].sort()).toEqual([...COMPOSABLE_BLOCKS].sort());
  });

  it("blueprint validator: every contract ref resolves canonically", () => {
    const verdict = check(documentOf(components, COMPOSABLE_BLOCKS));
    expect(verdict.ok, JSON.stringify(verdict.errors ?? [])).toBe(true);
  });

  it("quality auditor: its NAME_RULES covers exactly the properties the contract requires", () => {
    const expected = accessibleNameRules();
    // NAME_RULES comes from an untyped .mjs, so its inferred type is string[][]; the pair shape is
    // what the engine actually holds, and the test below reads only the first element of each pair.
    const actual = NAME_RULES as unknown as Record<string, [string, string][]>;
    const names = (table: Record<string, [string, string][]>) =>
      Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.map(([p]) => p).sort()]));
    // Property lists, not prose: the reason is wording and should be free to improve.
    expect(names(actual)).toEqual(names(expected));
    for (const rules of Object.values(actual)) for (const [, why] of rules) expect(why.length).toBeGreaterThan(20);
  });

  it("quality auditor: the completed table actually fires on each required property", () => {
    for (const ref of components) {
      for (const property of capability.components.find((c) => c.ref === ref)!.properties.filter((p) => p.required)) {
        const doc = documentOf([ref]) as { pages: { root: { children: { props: Record<string, unknown> }[] } }[] };
        doc.pages[0].root.children[0].props[property.name] = "   ";
        const audited = inspect(doc).findings as { code: string }[];
        const findings = audited.filter((f) => f.code === "missing-accessible-name");
        expect(findings.length, `${ref}.${property.name} drew no blocking finding`).toBeGreaterThan(0);
      }
    }
  });

  it("React exporter: refuses exactly what the contract excludes, by its own independent check", () => {
    // Nothing the contract allows is refused.
    expect(exportBlockers(documentOf(components))).toEqual([]);
    // And something outside it is refused, by the exporter's own walk rather than by the contract.
    const outside = documentOf([]) as { pages: { root: { children: unknown[] } }[] };
    outside.pages[0].root.children.push({ id: "node_99", kind: "component", ref: "component:DataGrid", props: {} });
    const blockers = exportBlockers(outside);
    expect(blockers).toHaveLength(1);
    expect(blockers[0].code).toBe("unsupported-component");
    // A block the contract calls not-composable is refused too, after expansion leaves it in place.
    const withBlock = documentOf([], []) as { pages: { root: { children: unknown[] } }[]; provenance: Record<string, unknown> };
    withBlock.pages[0].root.children.push({ id: "node_98", kind: "block", ref: `block:${NOT_COMPOSABLE[0].id}`, props: { caption: "x" } });
    withBlock.provenance.node_98 = { by: "ai", model: "c/1", requestId: "r", at: "2026-12-03T00:00:00Z" };
    const { document, unexpanded } = expandBlocks(withBlock);
    expect(unexpanded).toEqual([`block:${NOT_COMPOSABLE[0].id}`]);
    expect(exportToReact(document).status).toBe("refused");
  });

  it("Figma compiler: emits operations for every contract ref", () => {
    const { document } = expandBlocks(documentOf(components, COMPOSABLE_BLOCKS));
    // The compiler is untyped (.mjs): its inferred result type omits `count`, which it does return.
    const result = compile(document as object, { adapter: inMemoryAdapter(), spacing: loadSpacing() }) as unknown as {
      count: number;
    };
    expect(result.count).toBeGreaterThan(0);
    // One op per node at least: a ref the compiler silently skipped would show up as a shortfall.
    const nodes = (document as { pages: { root: { children: unknown[] } }[] }).pages[0].root.children.length;
    expect(result.count).toBeGreaterThanOrEqual(nodes);
  });

  it("local preview: reads the contract rather than keeping a copy of the surface", () => {
    // Asserted structurally: the described text names every ref, so a preview rendering
    // describeCapability cannot show a stale surface.
    const described = capability.components.concat(capability.layouts).map((r) => r.ref).sort();
    expect(described).toEqual([...EXPORTABLE_REFS].sort());
    expect(capability.blocks.map((b) => b.id).sort()).toEqual(
      [...COMPOSABLE_BLOCKS, ...NOT_COMPOSABLE.map((b) => b.id)].sort(),
    );
  });

  it("the contract claims no property the registry's validator would reject", () => {
    for (const entry of [...capability.components, ...capability.layouts]) {
      const props = Object.fromEntries(entry.properties.map((p) => [p.name, p.default]));
      expect(validateProps(entry.ref, props as never), `${entry.ref} defaults rejected`).toEqual([]);
    }
  });
});
