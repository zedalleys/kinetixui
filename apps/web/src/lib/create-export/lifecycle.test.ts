// @vitest-environment node
/**
 * lifecycle.test.ts — A8's lifecycle and security verification, for the items nothing else covers.
 *
 * A8 lists fourteen conditions. Nine already have owners and are deliberately not repeated here,
 * because a second copy of an assertion is a second thing to keep true:
 *
 *   cancellation, timeout, repeated requests, late responses, stale response rejection
 *       → session.test.ts ("reports a cancelled request as cancelled", "reports a timeout as a
 *         timeout, not as a cancellation", "does not let an older request overwrite a newer result",
 *         "repeats a request without the first result leaking into the second")
 *   partial results, failed quality gates, unknown component references, unsupported properties
 *       → request.test.ts ("partially-supported: a mixed document keeps what it can…",
 *         "refuses to let invalid, unsupported, refused or failed output reach export",
 *         "invalid-output: a provider proposing an unknown ref is rejected, not exported",
 *         "invalid-output: a provider proposing an invalid property value is rejected")
 *
 * What is left, and is here: invalid schema, unknown BLOCK references, duplicate identifiers,
 * invalid dependency graphs, deterministic repeated export, and the security boundary — that a
 * property value cannot become code in the generated source, and that nothing in this pipeline
 * evaluates what it generates.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { ADAPTERS } from "../create-studio/registry";
import { exportToReact } from "./adapter";
import { BLOCK_COMPOSITIONS, COMPOSABLE_BLOCKS, expandBlocks } from "./blocks";
import { EXPORTABLE_REFS } from "./adapter";
import { exportCapability } from "./capability";

const PROVENANCE = { by: "ai", model: "lifecycle/1", requestId: "req_lifecycle", at: "2026-12-03T00:00:00Z" };

type Node = { id: string; kind: string; ref?: string; name?: string; props?: Record<string, unknown>; children?: Node[] };

function docOf(children: Node[], overrides: Record<string, unknown> = {}) {
  const root: Node = { id: "node_1", kind: "slot", name: "page", children };
  const provenance: Record<string, unknown> = {};
  // A FRESH object per node. Reusing one made every payload fixture below come back "refused" with
  // `migration-rejected: Circular or shared object reference` — a refusal earned by the fixture,
  // which would have read as the exporter defending itself against the payload. The shared-object
  // refusal is real and worth having, so it is asserted on its own below instead of by accident.
  const walk = (node: Node) => { provenance[node.id] = { ...PROVENANCE }; for (const c of node.children ?? []) walk(c); };
  walk(root);
  return {
    schemaVersion: 1, id: "proj_lifecycle01", name: "Lifecycle", domain: "domain:saas-admin",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [{ id: "page_home", name: "Home", route: "/", root }],
    nextNodeId: 99, provenance, ...overrides,
  };
}

const componentNode = (id: string, ref: string, props: Record<string, unknown> = {}): Node =>
  ({ id, kind: "component", ref, props: { ...ADAPTERS[ref].defaults, ...props } });

describe("A8 lifecycle: the conditions nothing else covers", () => {
  it("rejects an invalid schema before anything reads the document's meaning", () => {
    // Not a missing property but a wrong SHAPE: pages as an object rather than a list. The point is
    // that the canonical validator is what refuses it, not a downstream crash.
    const verdict = check(docOf([componentNode("node_2", "component:Button")], { pages: { home: {} } }));
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict.errors)).toMatch(/pages/);
  });

  it("rejects an unknown BLOCK reference, and names it", () => {
    const doc = docOf([{ id: "node_2", kind: "block", ref: "block:not-a-real-block", props: {} }]);
    const outcome = exportToReact(doc);
    expect(outcome.status).not.toBe("exported");
    expect(JSON.stringify(outcome.diagnostics)).toMatch(/not-a-real-block/);
  });

  it("rejects duplicate node identifiers rather than exporting one of them twice", () => {
    const doc = docOf([
      componentNode("node_2", "component:Button"),
      componentNode("node_2", "component:Badge"),
    ]);
    const verdict = check(doc);
    const refused = !verdict.ok || exportToReact(doc).status !== "exported";
    expect(refused, "two nodes sharing an id must not both be exported").toBe(true);
  });

  it("refuses a cyclic node graph instead of recursing until the stack ends", () => {
    // A child that is its own ancestor. Built by hand, because nothing in the generator can produce
    // it — which is exactly why the boundary is worth asserting: a hand-edited or
    // externally-supplied document reaches the same entry point.
    const parent: Node = { id: "node_2", kind: "slot", name: "panel", children: [] };
    parent.children!.push(parent);
    let outcome: string;
    try {
      outcome = exportToReact(docOf([parent])).status;
    } catch (error) {
      // A throw is an acceptable refusal here; a hang or a silently truncated export is not.
      outcome = `threw: ${String(error).slice(0, 60)}`;
    }
    expect(outcome).not.toBe("exported");
  });

  it("keeps every block composition inside the contract, so no expansion can depend on a missing ref", () => {
    // The dependency graph that DOES exist in this model: a composable block expands to component
    // refs, and each must be exportable or the expansion emits something the exporter cannot.
    // `composedOf` is derived from the composition's nodes by `exportCapability`, and is NOT a
    // field of BlockComposition. Reading `block.composedOf` here gave `undefined`, so this loop ran
    // zero times and the assertion below never executed once — a green test asserting nothing.
    const composed = new Map(exportCapability().blocks.map((b) => [b.id, b.composedOf]));
    let checked = 0;
    for (const block of BLOCK_COMPOSITIONS) {
      expect(COMPOSABLE_BLOCKS).toContain(block.id);
      const refs = composed.get(block.id) ?? [];
      expect(refs.length, `${block.id} expands to nothing, so the graph below is vacuous`).toBeGreaterThan(0);
      for (const ref of refs) {
        expect(EXPORTABLE_REFS, `${block.id} expands to ${ref}, which is not exportable`).toContain(ref);
        checked += 1;
      }
    }
    // The count is asserted so that a derivation returning empty can never pass as "all fine".
    expect(checked).toBeGreaterThanOrEqual(BLOCK_COMPOSITIONS.length);
  });

  it("expands a block to a document the canonical validator still accepts", () => {
    const doc = docOf(COMPOSABLE_BLOCKS.map((id, i) => ({ id: `node_${i + 2}`, kind: "block", ref: `block:${id}`, props: { caption: id } })));
    const expanded = expandBlocks(doc as never);
    expect(expanded.expansions.length).toBe(COMPOSABLE_BLOCKS.length);
    const verdict = check(expanded.document);
    expect(verdict.ok, `expansion produced an invalid document: ${JSON.stringify(verdict.errors ?? [])}`).toBe(true);
  });

  it("refuses a document whose nodes share one object, rather than exporting an aliased tree", () => {
    // Measured while writing this file: `migrateDocument` rejects a shared or circular object with
    // `migration-rejected`. It is the same guard the cyclic-graph arm above relies on, and it fires
    // on sharing as well as on cycles, which is why a fixture that reuses one provenance object
    // cannot be exported at all.
    const shared = { by: "ai", model: "lifecycle/1", requestId: "req_shared", at: "2026-12-03T00:00:00Z" };
    const doc = docOf([componentNode("node_2", "component:Button"), componentNode("node_3", "component:Badge")]);
    (doc as { provenance: Record<string, unknown> }).provenance = { node_1: shared, node_2: shared, node_3: shared };
    const outcome = exportToReact(doc);
    expect(outcome.status).toBe("refused");
    expect(JSON.stringify(outcome.diagnostics)).toMatch(/Circular or shared object reference/);
  });

  it("exports the same document to the same bytes, twice", () => {
    const doc = docOf([
      componentNode("node_2", "component:Alert", { title: "Repeat" }),
      componentNode("node_3", "component:Metric", { label: "Orders", value: "12" }),
      componentNode("node_4", "component:Tabs"),
    ]);
    const first = exportToReact(doc);
    const second = exportToReact(doc);
    if (first.status !== "exported" || second.status !== "exported") throw new Error("the fixture must export");
    expect(second.output.source).toBe(first.output.source);
    expect(second.output.theme).toBe(first.output.theme);
    expect(second.output.readme).toBe(first.output.readme);
  });
});

describe("A8 security: a property value is data, never code", () => {
  // The generated source is a string this repository writes to a file; nothing here evaluates it.
  // What a property value CAN do is end its own literal and continue as JSX or JavaScript, so each
  // of these is injected as the visible text of a component and the source inspected.
  const payloads: [string, string][] = [
    ["a JSX escape", `"} /><script>window.x=1</script>{"`],
    ["a template literal", "${process.env.HOME}"],
    ["a backtick and a brace", "`${}`"],
    ["a closing tag", "</Alert><Alert title='injected'"],
    ["a comment and a newline", "*/\n const stolen = 1; /*"],
    ["a quote pair", `it's "quoted"`],
  ];

  /** esbuild, resolved the way consumer-harness.ts resolves it: through vite's own dependency. */
  const esbuild = createRequire(require.resolve("vite/package.json"))("esbuild") as {
    transformSync: (input: string, options: object) => { code: string };
  };

  /**
   * The source with every double-quoted string literal removed. A payload is DATA if nothing
   * dangerous survives this: the exporter emits each value inside a JSX expression container as a
   * JSON string, so anything still present after stripping the literals is code.
   */
  function withoutStringLiterals(source: string): string {
    return source.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  }

  for (const [name, payload] of payloads) {
    it(`treats ${name} as data: it survives only inside a string literal, and the source still parses`, () => {
      const doc = docOf([componentNode("node_2", "component:Alert", { title: payload, description: "safe" })]);
      const outcome = exportToReact(doc);
      expect(outcome.status, `${name}: ${JSON.stringify(outcome.status === "exported" ? "" : outcome.diagnostics)}`).toBe("exported");
      if (outcome.status !== "exported") return;
      const source = outcome.output.source;

      // 1. Structure untouched: one Alert, and the payload's own markup did not become markup.
      expect(source.match(/<Alert /g)?.length ?? 0).toBe(1);
      expect(source.match(/<AlertTitle>/g)?.length ?? 0).toBe(1);

      // 2. Nothing dangerous outside a string literal. This is the general form of the check, and
      //    it is what the earlier version got wrong: it asserted `const stolen` and `${process.env`
      //    were absent from the whole source, but both are present and inert INSIDE the quotes —
      //    `${...}` is only a substitution in a template literal, and the exporter emits none.
      const stripped = withoutStringLiterals(source);
      for (const fragment of ["<script", "const stolen", "${process.env", "window.x", "title='injected'"]) {
        expect(stripped, `${fragment} appears outside a string literal`).not.toContain(fragment);
      }
      // `</Alert>` is the element's own closing tag, so its COUNT is the assertion: a payload that
      // closed the element early would make two.
      expect(stripped.match(/<\/Alert>/g)?.length ?? 0).toBe(1);

      // 3. The decisive one: a real parser accepts it. An injection that closed a literal or an
      //    element would be a syntax error here, which no string assertion can promise.
      expect(() => esbuild.transformSync(source, { loader: "tsx" })).not.toThrow();

      // 4. And the value is genuinely carried, rather than dropped to make the above easy. `<` is
      //    emitted as \u003c, which is why this compares the parsed literal and not raw bytes.
      const literal = source.slice(source.indexOf("<AlertTitle>") + "<AlertTitle>{".length);
      expect(JSON.parse(literal.slice(0, literal.indexOf("}</AlertTitle>")))).toBe(payload);
    });
  }

  it("evaluates nothing it generates: no eval, no Function, no child process in the export path", () => {
    // Read from the files rather than asserted in prose. `consumer-harness.ts` is excluded because
    // running the consumer's own tsc and bundler is its entire purpose, and it is test-only.
    const dir = __dirname;
    const modules = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "consumer-harness.ts");
    expect(modules.length).toBeGreaterThan(5);
    for (const file of modules) {
      const text = readFileSync(join(dir, file), "utf8");
      for (const forbidden of ["eval(", "new Function(", "child_process", "execSync", "vm.runIn"]) {
        expect(text, `${file} contains ${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it("makes no network request from the export path: no fetch, no http client", () => {
    const dir = __dirname;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "consumer-harness.ts")) {
      const text = readFileSync(join(dir, file), "utf8");
      // Covers the paid-AI and live-Figma prohibitions at the only place they could be violated:
      // this pipeline's own source. The provider is a seeded local function, and it stays one.
      for (const forbidden of ["fetch(", "axios", "node:https", "XMLHttpRequest", "api.openai", "figma.com/v1"]) {
        expect(text, `${file} contains ${forbidden}`).not.toContain(forbidden);
      }
    }
  });
});
