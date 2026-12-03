// @vitest-environment node
import { describe, expect, it } from "vitest";
import { childAt, childrenOf, componentAt } from "./test-support";
import { buildBlueprint, mockProvider } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, serialize } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { compile, inMemoryAdapter } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { reconcileFigma } from "../../../../../scripts/create-engines/pipeline.mjs";
import { ADAPTERS } from "../create-studio/registry";
import { EXPORTABLE_COMPONENTS, EXPORTABLE_REFS, exportBlockers, exportToReact } from "./adapter";
import { exportableProvider } from "./provider";
import { exportReact } from "./recovered/react-export";

const exportable = (brief = "a commerce storefront shop", options = {}) =>
  buildBlueprint({ brief, provider: exportableProvider(options) }).doc;

describe("the exportable surface is derived, not declared", () => {
  it("is exactly the Studio registry's adapters", () => {
    expect(EXPORTABLE_REFS).toEqual(Object.keys(ADAPTERS).sort());
    // M5.53 Track B added six. The list is still written out rather than computed from ADAPTERS,
    // because the point of this assertion is to notice a change in the surface, and an assertion
    // that derives the expectation from the thing it checks notices nothing.
    expect(EXPORTABLE_COMPONENTS).toEqual([
      "Alert", "AmountDisplay", "Avatar", "Badge", "Button", "Card", "DescriptionList", "Input",
      "Metric", "PriceBreakdown", "Progress", "ReferenceCode", "ResultState", "Switch", "Tabs",
    ]);
  });

  it("is a small fraction of the catalogue, which is the fact the diagnostics exist to carry", async () => {
    const { loadRegistries, catalogue } = await import("../../../../../scripts/create-engines/contracts.mjs");
    const cat = catalogue(loadRegistries());
    expect(cat.components.length).toBeGreaterThan(100);
    expect(EXPORTABLE_COMPONENTS.length).toBe(15);
    expect(cat.blocks.length).toBe(22);
  });
});

describe("a document the exporter cannot express is refused with reasons", () => {
  it("refuses every block in a standard blueprint, naming each node and ref", () => {
    const doc = buildBlueprint({ brief: "a commerce storefront shop", provider: mockProvider() }).doc;
    const outcome = exportToReact(doc);
    expect(outcome.status).toBe("refused");
    if (outcome.status !== "refused") return;
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    for (const d of outcome.diagnostics) {
      expect(d.code).toBe("unsupported-block");
      expect(d.severity).toBe("blocking");
      expect(d.nodeId).toMatch(/^node_/);
      expect(d.ref).toMatch(/^block:/);
    }
  });

  it("refuses a component with no Studio adapter and says what is exportable", () => {
    const doc = exportable();
    childrenOf(doc)[0] = { id: childAt(doc, 0, 0).id, kind: "component", ref: "component:DataGrid" };
    const outcome = exportToReact(doc);
    expect(outcome.status).toBe("refused");
    if (outcome.status !== "refused") return;
    expect(outcome.diagnostics[0].code).toBe("unsupported-component");
    expect(outcome.diagnostics[0].message).toContain("Alert, AmountDisplay, Avatar, Badge, Button, Card, DescriptionList, Input, Metric, PriceBreakdown, Progress, ReferenceCode, ResultState, Switch, Tabs");
  });

  it("refuses a node kind it does not render", () => {
    const doc = exportable();
    // A kind the model does not have, which is what this test is about. The cast is the
    // deliberate invalidity, not a way around a type that is inconvenient: `exportBlockers` must
    // report `unsupported-node-kind` for a document carrying one.
    (childAt(doc, 0, 0) as { kind: string }).kind = "widget";
    expect(exportBlockers(doc).map((d) => d.code)).toContain("unsupported-node-kind");
  });

  it("never throws, whatever it is handed", () => {
    for (const input of [null, undefined, {}, { pages: null }, { pages: [{}] }, 42, "x"]) {
      expect(() => exportBlockers(input)).not.toThrow();
    }
  });
});

describe("the blocker check is what converts a crash into a diagnostic", () => {
  // The recovered exporter throws on an unsupported ref. That is correct for it and useless to a
  // caller, so the adapter checks first. Both arms run the SAME document: unguarded it throws,
  // guarded it returns reasons. The difference is the check, which is what makes it load-bearing.
  it("throws when called directly and refuses politely through the adapter", async () => {
    const blocky = buildBlueprint({ brief: "a commerce storefront shop", provider: mockProvider() }).doc;
    const { migrateDocument } = await import("../create-studio/model");
    expect(() => migrateDocument(blocky)).toThrow(/block editing is not supported/);
    const outcome = exportToReact(blocky);
    expect(outcome.status).toBe("refused");
    expect(outcome.diagnostics.every((d) => d.code === "unsupported-block")).toBe(true);
  });

  it("reports a disagreement between the check and the exporter as its own defect", () => {
    // Nothing should reach `export-threw`. The code exists so that if the two ever diverge the run
    // says so instead of looking like a success, and this asserts the honest path stays honest.
    const outcome = exportToReact(exportable());
    expect(outcome.status).toBe("exported");
  });
});

describe("generated source only names symbols the library publishes", () => {
  const outcome = exportToReact(exportable("an education learning dashboard for a school"));

  it("imports from the package, never from a workspace alias or a deep path", () => {
    expect(outcome.status).toBe("exported");
    if (outcome.status !== "exported") return;
    expect(outcome.output.source).toContain('from "@kinetixui/ui"');
    expect(outcome.output.source).not.toContain("@/");
    expect(outcome.output.source).not.toMatch(/@kinetixui\/ui\//);
  });

  it("imports no symbol the package does not export", async () => {
    if (outcome.status !== "exported") return;
    const match = /import \{ ([^}]+) \} from "@kinetixui\/ui";/.exec(outcome.output.source);
    expect(match, "the generated source must import from the package").toBeTruthy();
    const symbols = match![1].split(",").map((s) => s.trim());
    const ui = await import("@kinetixui/ui");
    for (const symbol of symbols) expect(symbol in ui, `@kinetixui/ui does not export ${symbol}`).toBe(true);
  });

  it("escapes a string that would otherwise close the script", async () => {
    const { ADAPTERS } = await import("../create-studio/registry");
    const doc = exportable();
    // The payload goes in a Card's `title`, a text control that exists — an earlier version of this
    // test put it on whatever node came first and the registry rejected the unknown prop, so the
    // test failed for a reason that had nothing to do with escaping.
    const first = childAt(doc, 0, 0);
    childrenOf(doc)[0] = {
      id: first.id,
      kind: "component",
      ref: "component:Card",
      props: { ...ADAPTERS["component:Card"].defaults, title: "</script><script>alert(1)</script>" },
    };
    const out = exportToReact(doc);
    expect(out.status).toBe("exported");
    if (out.status !== "exported") return;
    // The exporter JSON-encodes every value and escapes `<`, so the payload cannot leave the string.
    expect(out.output.source).not.toContain("</script>");
    expect(out.output.source).toContain("\\u003c");
  });

  it("executes nothing from the provider: the output is source text, never evaluated", () => {
    const out = exportToReact(exportable());
    expect(out.status).toBe("exported");
    if (out.status !== "exported") return;
    expect(typeof out.output.source).toBe("string");
    expect(out.output.source).not.toMatch(/\beval\(|new Function\(/);
  });
});

describe("the chain before export still holds", () => {
  it("rejects an invalid document before the exporter is reached", () => {
    const doc = exportable();
    doc.pages = [];
    expect(check(doc).ok).toBe(false);
    const outcome = exportToReact(doc);
    expect(outcome.status).toBe("refused");
    if (outcome.status === "refused") expect(outcome.diagnostics[0].code).toBe("migration-rejected");
  });

  it("refuses a duplicate node identifier", () => {
    const doc = exportable();
    childAt(doc, 0, 1).id = childAt(doc, 0, 0).id;
    const outcome = exportToReact(doc);
    expect(outcome.status).toBe("refused");
  });

  it("keeps a blocking quality finding ahead of export", () => {
    const doc = exportable();
    componentAt(doc, 0, 0).props = { ...componentAt(doc, 0, 0).props, gap: "12px" };
    const audit = inspect(doc);
    expect(audit.findings.some((f: { code: string; severity: string }) => f.code === "raw-dimension" && f.severity === "blocking")).toBe(true);
  });

  it("still produces a Figma specification for the same document, and reconciles two compiles", () => {
    const doc = exportable();
    const first = compile(doc, { adapter: inMemoryAdapter() });
    const second = compile(doc, { adapter: inMemoryAdapter() });
    expect(first.count).toBeGreaterThan(0);
    expect(reconcileFigma(first, second).conflicts).toEqual([]);
  });
});

describe("repetition", () => {
  it("exports byte-identically twice, source, theme and readme", () => {
    const a = exportToReact(exportable());
    const b = exportToReact(exportable());
    expect(a.status).toBe("exported");
    if (a.status !== "exported" || b.status !== "exported") return;
    expect(a.output.source).toBe(b.output.source);
    expect(a.output.theme).toBe(b.output.theme);
    expect(a.output.readme).toBe(b.output.readme);
  });

  it("gives a different seed different source, so determinism is not a constant", () => {
    const a = exportToReact(exportable("a commerce storefront shop", { seed: 1 }));
    const b = exportToReact(exportable("a commerce storefront shop", { seed: 9 }));
    if (a.status !== "exported" || b.status !== "exported") return;
    expect(a.output.source).not.toBe(b.output.source);
  });

  it("produces the same document for the same brief, as the blueprint engine already guaranteed", () => {
    expect(serialize(exportable())).toBe(serialize(exportable()));
  });
});

describe("the recovered exporter is used, not reimplemented", () => {
  it("produces output identical to calling the recovered function directly", async () => {
    const { migrateDocument } = await import("../create-studio/model");
    const doc = exportable();
    const direct = exportReact(migrateDocument(doc));
    const viaAdapter = exportToReact(doc);
    expect(viaAdapter.status).toBe("exported");
    if (viaAdapter.status !== "exported") return;
    // The adapter adds a boundary, not behaviour. If these ever diverge, the recovered
    // implementation has been edited in passing and is no longer the one that was reviewed.
    expect(viaAdapter.output.source).toBe(direct.source);
    expect(viaAdapter.output.theme).toBe(direct.theme);
    expect(viaAdapter.output.readme).toBe(direct.readme);
  });
});
