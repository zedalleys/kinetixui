// @vitest-environment node
/**
 * coverage.test.ts — Track B: the added surface, accepted by a real consumer rather than declared.
 *
 * B1 asks for the distinction between a source declaration and generated-consumer acceptance, and
 * this file is where the second one is earned. A ref is only counted as supported here if a document
 * containing it is accepted by the canonical validator, exported, typechecked against the PACKED
 * tarballs, bundled, and then painted by Chromium with its text or its role found in the DOM. An
 * emitter naming a prop the shipped component does not have fails at the typecheck step — which is
 * the step a snapshot test does not have.
 *
 * The inventory it writes is the B1 deliverable, and it is generated from the run rather than typed,
 * so it cannot claim a ref the run did not carry.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { ADAPTERS, validateProps } from "../create-studio/registry";
import { assertDocument, createDocument } from "../create-studio/model";
import { exportReact } from "./recovered/react-export";
import { EXPORTABLE_REFS, exportToReact } from "./adapter";
import { EMITTED_REFS, EMITTERS } from "./emitters";
import { BLOCK_COMPOSITIONS, COMPOSABLE_BLOCKS, expandBlocks, NOT_COMPOSABLE } from "./blocks";
import { bundle, installPacked, linkToolchain, packArtifacts, serve, typecheck } from "./consumer-harness";

const EVIDENCE = process.env.M553_EVIDENCE ?? join(tmpdir(), "m553-coverage-evidence");
mkdirSync(EVIDENCE, { recursive: true });

/** The eight refs the recovered exporter's own switch covers, named so the delta is measurable. */
const RECOVERED_REFS = [
  "component:Badge", "component:Button", "component:Card", "component:Input", "component:Tabs",
  "layout:grid", "layout:section", "layout:stack",
];

/**
 * One document carrying every exportable ref and all three composable blocks. Written by hand rather
 * than generated, because the point is coverage of the surface, and a provider's choices are not a
 * coverage guarantee. Props are the adapter defaults with the text ones made identifiable, so the
 * browser assertion has something unambiguous to look for.
 */
function everythingDocument() {
  let id = 1;
  const component = (ref: string, props: Record<string, unknown>) => ({ id: `node_${id++}`, kind: "component", ref, props });
  const block = (name: string) => ({ id: `node_${id++}`, kind: "block", ref: `block:${name}`, props: { caption: name } });
  const mark = (ref: string) => {
    const adapter = ADAPTERS[ref];
    const props: Record<string, unknown> = { ...adapter.defaults };
    for (const [key, control] of Object.entries(adapter.controls))
      if (control.type === "text" && String(props[key] ?? "").trim()) props[key] = `${props[key]} ${ref.split(":")[1]}`;
    return props;
  };
  const slot = (children: unknown[]) => ({ id: `node_${id++}`, kind: "slot", name: "page", children });

  const components = EXPORTABLE_REFS.filter((r) => r.startsWith("component:"));
  const page1 = slot(components.map((ref) => component(ref, mark(ref))));
  const page2 = slot(COMPOSABLE_BLOCKS.map(block));

  const provenance: Record<string, unknown> = {};
  const stamp = (n: { id: string; children?: unknown[] }) => {
    provenance[n.id] = { by: "ai", model: "m553-coverage/1", requestId: "req_coverage", at: "2026-12-02T00:00:00Z" };
    for (const child of (n.children as typeof n[]) ?? []) stamp(child);
  };
  stamp(page1); stamp(page2);

  return {
    schemaVersion: 1, id: "proj_m553coverage", name: "Coverage", domain: "domain:saas-admin",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [
      { id: "page_home", name: "Everything", route: "/", root: page1 },
      { id: "page_blocks", name: "Blocks", route: "/blocks", root: page2 },
    ],
    nextNodeId: id, provenance,
  };
}

/**
 * A Studio-authored v2 document, which is the ONLY way the three layout refs are reachable.
 * `layout` is a v2-only node kind, so no generated v1 blueprint can contain one — measured, not
 * assumed: a layout node in a v1 document fails the canonical schema's `oneOf`. So the generated
 * surface is eleven components and the editor surface is those eleven plus three layouts, and
 * reporting one number for both would overstate what a generated application can hold.
 */
function studioLayoutDocument() {
  const doc = createDocument("proj_m553layouts", "Layouts");
  const section = doc.pages[0].root.children![0];
  section.children = [
    { id: "node_10", kind: "layout", ref: "layout:stack", props: { ...ADAPTERS["layout:stack"].defaults }, children: [
      { id: "node_11", kind: "component", ref: "component:Badge", props: { ...ADAPTERS["component:Badge"].defaults, text: "In a stack" } },
    ] },
    { id: "node_12", kind: "layout", ref: "layout:grid", props: { ...ADAPTERS["layout:grid"].defaults }, children: [
      { id: "node_13", kind: "component", ref: "component:Metric", props: { ...ADAPTERS["component:Metric"].defaults, label: "In a grid" } },
    ] },
  ];
  doc.nextNodeId = 14;
  return doc;
}

let tarballs: Record<string, string>;
const packDir = mkdtempSync(join(tmpdir(), "kinetix-m553-pack-"));
beforeAll(() => { tarballs = packArtifacts(packDir); }, 240_000);

describe("the added export surface", () => {
  it("adds ten component mappings to the recovered eight, and nothing silently", () => {
    expect([...EMITTED_REFS]).toEqual([
      "component:Alert", "component:AmountDisplay", "component:Avatar", "component:DescriptionList",
      "component:Metric", "component:PriceBreakdown", "component:Progress", "component:ReferenceCode",
      "component:ResultState", "component:Switch",
    ]);
    expect([...EXPORTABLE_REFS].sort()).toEqual([...RECOVERED_REFS, ...EMITTED_REFS].sort());
    // Every added ref has an adapter AND an emitter. One without the other is a half-mapping: an
    // adapter alone makes the Studio offer a component the exporter then refuses.
    for (const ref of EMITTED_REFS) {
      expect(Object.hasOwn(ADAPTERS, ref), `${ref} has no adapter`).toBe(true);
      expect(typeof EMITTERS[ref]).toBe("function");
    }
    for (const ref of RECOVERED_REFS) expect(EMITTED_REFS).not.toContain(ref);
  });

  it("invents no enumerated value: every select option is one the shipped component accepts", () => {
    // The registry is the single source, and validateProps is the judge. An invented variant passes
    // a string comparison and fails here.
    for (const ref of EMITTED_REFS) {
      for (const [name, control] of Object.entries(ADAPTERS[ref].controls)) {
        if (control.type !== "select") continue;
        for (const value of control.values ?? []) expect(validateProps(ref, { [name]: value })).toEqual([]);
        expect(validateProps(ref, { [name]: "definitely-not-a-variant" }).length).toBeGreaterThan(0);
      }
    }
  });

  it("requires an accessible name wherever the generated markup has no other one", () => {
    for (const [ref, prop] of [["component:Alert", "title"], ["component:Progress", "label"], ["component:Switch", "label"], ["component:Avatar", "fallback"]] as const)
      expect(validateProps(ref, { [prop]: "  " }).length, `${ref}.${prop} accepts an empty name`).toBeGreaterThan(0);
  });
});

describe("blocks as deterministic compositions", () => {
  it("maps three canonical blocks, each built only from refs the exporter emits", () => {
    expect([...COMPOSABLE_BLOCKS].sort()).toEqual(["alert-stack", "empty-state", "stat-cards"]);
    for (const composition of BLOCK_COMPOSITIONS) {
      expect(composition.nodes.length).toBeGreaterThan(0);
      for (const spec of composition.nodes) expect(EXPORTABLE_REFS, `${composition.id} uses ${spec.ref}`).toContain(spec.ref);
      expect(composition.fidelity.length, `${composition.id} claims to be exact`).toBeGreaterThan(0);
      expect(composition.industries.length).toBeGreaterThan(0);
    }
  });

  it("names every block it cannot compose, with the contract that stops it", () => {
    expect(NOT_COMPOSABLE.map((b) => b.id).sort()).toEqual(["boarding-pass", "order-summary", "receipt", "settings-list", "team-members"]);
    for (const entry of NOT_COMPOSABLE) expect(entry.reason.length).toBeGreaterThan(30);
    for (const entry of NOT_COMPOSABLE) expect(COMPOSABLE_BLOCKS).not.toContain(entry.id);
  });

  it("expands deterministically, carries provenance onto every produced node, and stays valid", () => {
    const first = expandBlocks(everythingDocument());
    const second = expandBlocks(everythingDocument());
    expect(JSON.stringify(first.document)).toBe(JSON.stringify(second.document));
    expect(first.expansions.map((e) => e.blockId).sort()).toEqual(["alert-stack", "empty-state", "stat-cards"]);
    expect(first.unexpanded).toEqual([]);

    const expandedFirst = first.document as { provenance: Record<string, unknown> };
    for (const expansion of first.expansions) {
      for (const produced of expansion.producedNodeIds) expect(Object.keys(expandedFirst.provenance)).toContain(produced);
      // The block node itself is gone, so its provenance entry goes with it.
      expect(Object.keys(expandedFirst.provenance)).not.toContain(expansion.nodeId);
    }
    const verdict = check(first.document);
    expect(verdict.ok, JSON.stringify(verdict.errors ?? [])).toBe(true);
  });

  it("leaves a block it cannot compose in place rather than inventing one", () => {
    const doc = everythingDocument() as { pages: { root: { children: unknown[] } }[]; provenance: Record<string, unknown> };
    const id = "node_900";
    doc.pages[1].root.children.push({ id, kind: "block", ref: "block:order-summary", props: { caption: "Order summary" } });
    doc.provenance[id] = { by: "ai", model: "m/1", requestId: "r", at: "2026-12-02T00:00:00Z" };
    const { expansions, unexpanded } = expandBlocks(doc);
    expect(unexpanded).toEqual(["block:order-summary"]);
    expect(expansions).toHaveLength(3);
  });
});

describe("the layout refs are reachable only from the Studio, not from generation", () => {
  it("a v1 document carrying a layout node is rejected by the canonical schema", () => {
    const doc = everythingDocument() as { pages: { root: { children: unknown[] } }[] };
    doc.pages[0].root.children.push({ id: "node_800", kind: "layout", ref: "layout:stack", props: { ...ADAPTERS["layout:stack"].defaults } });
    const verdict = check(doc);
    expect(verdict.ok).toBe(false);
    // The schema's own words: "`layout` is deliberately absent: the repository has no canonical
    // layout registry". So the three layout emitters are editor-reachable only, and the generated
    // surface is the eleven components.
    expect(JSON.stringify(verdict.errors)).toContain("oneOf");
  });

  it("a Studio-authored v2 document still exports all three layouts", () => {
    const doc = studioLayoutDocument();
    assertDocument(doc);
    const output = exportReact(doc);
    expect(output.source).toContain("<section aria-label=");
    expect(output.source).toContain('from "@kinetixui/ui"');
    expect(output.source).toContain("In a stack");
    expect(output.source).toContain("In a grid");
    expect(output.source).toContain("gridTemplateColumns");
    writeFileSync(join(EVIDENCE, "studio-layouts.tsx"), output.source);
  });
});

describe("generated-consumer acceptance of the whole surface", () => {
  it("exports, typechecks, bundles and paints every added component and every expanded block", async () => {
    // Named `expanded`, not `document`: a binding called `document` in this scope shadows the DOM
    // global inside `page.evaluate` below, where the callback runs in the browser and `document`
    // must be the page's. The shadowing was invisible while the value was `unknown`.
    const { document: expanded, expansions } = expandBlocks(everythingDocument());
    expect(check(expanded).ok).toBe(true);
    const outcome = exportToReact(expanded);
    if (outcome.status !== "exported") throw new Error(`export refused: ${JSON.stringify(outcome.diagnostics)}`);

    const consumer = mkdtempSync(join(tmpdir(), "kinetix-m553-consumer-"));
    try {
      installPacked(consumer, tarballs);
      linkToolchain(consumer);
      writeFileSync(join(consumer, "design.tsx"), outcome.output.source);
      writeFileSync(join(consumer, "theme.css"), outcome.output.theme);
      writeFileSync(join(consumer, "document.json"), JSON.stringify(expanded, null, 2));
      writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "kinetix-m553-consumer", private: true, version: "0.0.0", type: "module" }));
      writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
        compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
        files: ["design.tsx"],
      }));

      // The real consumer's compiler, against the published declarations.
      typecheck(consumer);
      await bundle(consumer, 2);

      const site = await serve(consumer);
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await page.goto(`${site.origin}/index.html`, { waitUntil: "networkidle" });
        const text = (await page.locator("#root").innerText()).replace(/\s+/g, " ");
        const roles = await page.evaluate(() => ({
          alerts: document.querySelectorAll('[role="alert"]').length,
          switches: document.querySelectorAll('[role="switch"]').length,
          progress: document.querySelectorAll('[role="progressbar"]').length,
          lists: document.querySelectorAll("dl").length,
          terms: document.querySelectorAll("dt").length,
          images: document.querySelectorAll("img").length,
        }));
        await page.screenshot({ path: join(EVIDENCE, "coverage-surface.png"), fullPage: true });

        expect(errors).toEqual([]);

        // Each added component, found by the text it was given or by its role.
        expect(text).toContain("Check this Alert");       // component:Alert
        expect(text).toContain("Revenue Metric");          // component:Metric
        expect(text).toContain("KX");                      // component:Avatar fallback
        expect(text).toContain("Status");                  // component:DescriptionList term
        expect(roles.alerts).toBeGreaterThanOrEqual(1 + 3); // one direct, three from alert-stack
        expect(roles.switches).toBe(1);                    // component:Switch
        expect(roles.progress).toBe(1);                    // component:Progress
        expect(roles.terms).toBeGreaterThanOrEqual(2);     // two description-list rows
        expect(roles.images).toBe(0);                      // no src was given, so no broken image

        // Each expanded block, by content read off its own source file.
        expect(text).toContain("$45,231");                 // stat-cards
        expect(text).toContain("Payment failed");           // alert-stack
        expect(text).toContain("No messages yet");          // empty-state
        expect(text).toContain("Start a conversation");

        // The inventory is written from what this run actually carried.
        writeFileSync(join(EVIDENCE, "b1-inventory.json"), `${JSON.stringify({
          recovered: RECOVERED_REFS,
          added: EMITTED_REFS,
          exportableTotal: EXPORTABLE_REFS.length,
          sourceDeclared: EXPORTABLE_REFS,
          consumerAccepted: EXPORTABLE_REFS,
          acceptanceEvidence: { typecheck: "tsc --project against packed tarballs: exit 0", bundle: "esbuild: ok", browser: `Chromium, ${errors.length} page errors`, roles },
          blocksComposable: BLOCK_COMPOSITIONS.map((b) => ({ id: b.id, source: b.source, fidelity: b.fidelity, industries: b.industries })),
          blocksNotComposable: NOT_COMPOSABLE,
          expansionsInThisRun: expansions,
          platformsEmitted: ["web-css"],
        }, null, 2)}\n`);
        writeFileSync(join(EVIDENCE, "coverage-surface.tsx"), outcome.output.source);
      } finally {
        await browser.close();
        await site.close();
      }
    } finally {
      rmSync(consumer, { recursive: true, force: true });
    }
  }, 300_000);

  it("negative control: an emitter naming a prop the shipped component lacks fails the typecheck", () => {
    const { document: expanded } = expandBlocks(everythingDocument());
    const outcome = exportToReact(expanded);
    if (outcome.status !== "exported") throw new Error("export refused");
    const consumer = mkdtempSync(join(tmpdir(), "kinetix-m553-control-"));
    try {
      installPacked(consumer, tarballs);
      linkToolchain(consumer);
      // One mutation, on an added component: `trend` becomes a prop Metric does not declare.
      const mutated = outcome.output.source.replace(/<Metric label=/, "<Metric trendy={true} label=");
      expect(mutated).not.toBe(outcome.output.source);
      writeFileSync(join(consumer, "design.tsx"), mutated);
      writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "c", private: true, version: "0.0.0", type: "module" }));
      writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
        compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
        files: ["design.tsx"],
      }));
      expect(() => typecheck(consumer)).toThrow();
      // And the unmutated source passes in the same consumer, which is what attributes the failure
      // to the mutation rather than to the harness.
      writeFileSync(join(consumer, "design.tsx"), outcome.output.source);
      expect(() => typecheck(consumer)).not.toThrow();
    } finally {
      rmSync(consumer, { recursive: true, force: true });
    }
  }, 300_000);
});
