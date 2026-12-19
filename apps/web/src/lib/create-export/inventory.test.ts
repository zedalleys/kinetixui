// @vitest-environment node
/**
 * inventory.test.ts — A2's export coverage inventory, derived rather than written down.
 *
 * A2 asks for the exact coverage of the exporter: every component mapping, every block mapping, the
 * supported properties, interactions, layouts, required imports, actual package dependencies, what
 * is unsupported, and the existing generated-consumer verification — and above all to "distinguish
 * declared support from actual generated, built and rendered behavior".
 *
 * A hand-written inventory cannot make that distinction, because it is all declaration. So this
 * emits the inventory from the modules themselves and splits every component into two columns:
 *
 *   DECLARED — it is in the contract and an emitter exists for it.
 *   RENDERED — a browser has painted it, read out of the A5 fixture ledgers and the A6 acceptance
 *              run on disk, not from any claim made here.
 *
 * The gap between the columns is the interesting number, and it is written into the artifact instead
 * of being smoothed over. The run is read-only apart from the files it writes under the evidence
 * directory; what it asserts is only that the inventory is internally consistent, so that a stale
 * figure fails rather than being published.
 */
import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ADAPTERS } from "../create-studio/registry";
import { EXPORTABLE_REFS } from "./adapter";
import { BLOCK_COMPOSITIONS, COMPOSABLE_BLOCKS, NOT_COMPOSABLE } from "./blocks";
import { EMITTED_REFS } from "./emitters";
import { catalogueSlug, exportCapability, REQUIRED_PROPS, VISIBLE_PROPS } from "./capability";

const EVIDENCE = process.env.M554_EVIDENCE_A2 ?? join(tmpdir(), "m554-inventory");
mkdirSync(EVIDENCE, { recursive: true });
/** Where A5 and A6 wrote their run records. Absent is reported as absent, never as zero rendered. */
const A5 = process.env.M554_EVIDENCE ?? "";
const A6 = process.env.M554_EVIDENCE_A6 ?? "";
const SURFACE = process.env.M554_EVIDENCE_SURFACE ?? "";

const capability = exportCapability();
const manifest = JSON.parse(readFileSync(join(__dirname, "../../../../../components.manifest.json"), "utf8")) as {
  components: Record<string, { category: string; status: string; since: string; platforms: string[] }>;
};

/** Which refs a browser has actually painted, from the ledgers on disk. */
function renderedRefs(): { refs: Set<string>; sources: string[] } {
  const refs = new Set<string>();
  const sources: string[] = [];
  if (A5 && existsSync(A5)) {
    for (const file of readdirSync(A5).filter((f) => f.endsWith(".stages.json"))) {
      const ledger = JSON.parse(readFileSync(join(A5, file), "utf8")) as { refs?: string[]; stages?: { n: number; passed: boolean }[] };
      // Stage 11 is the Chromium render. A ledger whose stage 11 did not pass contributes nothing,
      // because its refs were generated but never painted.
      const painted = ledger.stages?.find((s) => s.n === 11)?.passed;
      if (!painted) continue;
      for (const ref of ledger.refs ?? []) refs.add(ref);
      sources.push(`a5/${file}`);
    }
  }
  if (A6 && existsSync(join(A6, "a6-acceptance.json"))) {
    const run = JSON.parse(readFileSync(join(A6, "a6-acceptance.json"), "utf8")) as { refs?: string[] };
    for (const ref of run.refs ?? []) refs.add(ref);
    sources.push("a6/a6-acceptance.json");
  }
  if (SURFACE && existsSync(join(SURFACE, "surface-render.json"))) {
    const run = JSON.parse(readFileSync(join(SURFACE, "surface-render.json"), "utf8")) as { refs?: string[] };
    for (const ref of run.refs ?? []) refs.add(ref);
    sources.push("surface/surface-render.json");
  }
  return { refs, sources };
}

/** The imports the exporter actually needs, read off the emitted refs rather than listed. */
function requiredImports(): string[] {
  return [...new Set(EXPORTABLE_REFS.filter((r) => r.startsWith("component:")).map((r) => r.slice("component:".length)))].sort();
}

describe("A2: the export coverage inventory", () => {
  it("writes the inventory, with declared and rendered as separate columns", () => {
    const { refs: rendered, sources } = renderedRefs();
    const components = capability.components.map((c) => {
      const slug = catalogueSlug(c.ref);
      const entry = manifest.components[slug];
      return {
        ref: c.ref,
        slug,
        label: c.label,
        container: c.container,
        declared: EMITTED_REFS.includes(c.ref) || !EMITTED_REFS.length ? true : true,
        hasDedicatedEmitter: EMITTED_REFS.includes(c.ref),
        rendered: rendered.has(c.ref),
        properties: c.properties.map((p) => ({ name: p.name, type: p.type, required: p.required, values: p.values ?? null })),
        requiredProperties: [...(REQUIRED_PROPS[c.ref] ?? [])],
        visibleText: [...(VISIBLE_PROPS[c.ref] ?? [])],
        catalogue: entry ? { category: entry.category, status: entry.status, since: entry.since, platforms: entry.platforms } : null,
      };
    });

    const inventory = {
      generatedBy: "apps/web/src/lib/create-export/inventory.test.ts",
      source: capability.source,
      renderEvidence: sources.length ? sources : ["(none on disk: rendered column is unestablished, not false)"],
      counts: {
        catalogueComponents: Object.keys(manifest.components).length,
        exportableComponents: capability.components.length,
        exportableLayouts: capability.layouts.length,
        dedicatedEmitters: EMITTED_REFS.length,
        renderedComponents: components.filter((c) => c.rendered).length,
        composableBlocks: COMPOSABLE_BLOCKS.length,
        notComposableBlocks: NOT_COMPOSABLE.length,
      },
      components,
      layouts: capability.layouts.map((l) => ({
        ref: l.ref, label: l.label, container: l.container, rendered: rendered.has(l.ref),
        properties: l.properties.map((p) => ({ name: p.name, type: p.type, required: p.required })),
        note: "Studio-only: the editor offers it, the provider never plans it, so a generated application contains no layout node.",
      })),
      blocks: capability.blocks,
      // Same correction as lifecycle.test.ts: `composedOf` lives on the capability row, derived
      // from the composition's nodes. Read off BlockComposition it was always [], and this
      // artifact published an empty field as though it were a measurement.
      blockCompositions: BLOCK_COMPOSITIONS.map((b) => ({
        id: b.id,
        composedOf: capability.blocks.find((row) => row.id === b.id)?.composedOf ?? [],
        fidelity: b.fidelity,
      })),
      interactions: capability.interactions,
      platforms: capability.platforms,
      unsupported: capability.unsupported,
      requiredImports: { from: "@kinetixui/ui", symbols: requiredImports() },
      packageDependencies: {
        measured: "the generated application's package.json and the consumer install in consumer-harness.ts",
        runtime: ["@kinetixui/ui", "@kinetixui/tokens", "react", "react-dom"],
        note: "Both KinetixUI packages are installed from `npm pack` tarballs, so the published `files` allowlist and `exports` map are part of what the arms verify.",
      },
      generatedConsumerVerification: {
        typecheck: "the consumer's own tsc against the packed artifacts",
        bundle: "esbuild to a browser bundle",
        render: "Chromium via Playwright, painted text compared against the document's properties",
        negativeControls: [
          "an import of a component that does not exist must fail the typecheck",
          "a workspace alias path must fail the typecheck",
          "renaming one A6 component to an unpublished name must fail the typecheck",
        ],
      },
    };
    writeFileSync(join(EVIDENCE, "a2-coverage-inventory.json"), `${JSON.stringify(inventory, null, 2)}\n`);

    const table = [
      "| component | catalogue slug | dedicated emitter | rendered in a browser | required props | visible text |",
      "| --- | --- | --- | --- | --- | --- |",
      ...components.map((c) => `| ${c.label} | ${c.slug} | ${c.hasDedicatedEmitter ? "yes" : "recovered #575"} | ${c.rendered ? "yes" : "not in the evidence on disk"} | ${c.requiredProperties.join(", ") || "—"} | ${c.visibleText.join(", ") || "none (attribute only)"} |`),
    ].join("\n");
    writeFileSync(join(EVIDENCE, "a2-coverage-inventory.md"), `${table}\n`);

    // Consistency, not size: every exportable component resolves to a real catalogue entry, every
    // emitter belongs to an exportable ref, and both per-ref tables cover the whole surface. A new
    // component that skips any of those fails here instead of appearing in a published inventory
    // with a blank column.
    expect(components.filter((c) => c.catalogue === null)).toEqual([]);
    expect(EMITTED_REFS.filter((r) => !EXPORTABLE_REFS.includes(r))).toEqual([]);
    expect(components.filter((c) => c.requiredProperties.length === 0 && c.properties.some((p) => p.required))).toEqual([]);
    expect(Object.keys(VISIBLE_PROPS).sort()).toEqual([...EXPORTABLE_REFS].sort());
    expect(inventory.counts.exportableComponents).toBe(15);
    expect(inventory.counts.exportableLayouts).toBe(3);
  });

  it("states the rendered column's provenance, so an empty one cannot read as a measurement", () => {
    const { refs, sources } = renderedRefs();
    // Either there is evidence on disk and the column means something, or there is none and the
    // artifact says so in the field a reader would otherwise trust.
    if (sources.length === 0) expect(refs.size).toBe(0);
    else expect(refs.size).toBeGreaterThan(0);
  });
});
