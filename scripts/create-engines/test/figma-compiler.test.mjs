import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ROOT, loadRegistries } from "../contracts.mjs";
import { buildBlueprint } from "../blueprint.mjs";
import { assertLocalOnly, compile, inMemoryAdapter, loadSpacing } from "../figma-compiler.mjs";

const registries = loadRegistries();
const spacing = loadSpacing();
const { doc } = buildBlueprint({ brief: "A storefront for a commerce shop with pricing", registries });

describe("compiling a document to Figma operations", () => {
  it("emits a page frame carrying the route, and a frame per node", () => {
    const { ops, pages } = compile(doc, { registries, spacing });
    assert.equal(pages.length, doc.pages.length);
    const pageFrames = ops.filter((o) => o.op === "createFrame" && o.pageId);
    assert.deepEqual(pageFrames.map((o) => o.route), doc.pages.map((p) => p.route));
    const nodeCount = doc.pages.reduce((n, p) => {
      const count = (node) => 1 + (node.children ?? []).reduce((m, c) => m + count(c), 0);
      return n + count(p.root);
    }, 0);
    assert.equal(ops.filter((o) => o.op === "createFrame" && o.nodeId).length, nodeCount);
  });

  it("turns a caption into a text child, and leaves every other prop as data", () => {
    const { ops } = compile(doc, { registries, spacing });
    const texts = ops.filter((o) => o.op === "createText");
    assert.ok(texts.length > 0);
    for (const text of texts) assert.equal(text.role, "caption");
    // nothing else became visible text
    assert.equal(texts.length, ops.filter((o) => o.op === "createText" && o.characters).length);
  });

  it("produces an identical operation log on a second run", () => {
    assert.equal(JSON.stringify(compile(doc, { registries, spacing }).ops), JSON.stringify(compile(doc, { registries, spacing }).ops));
  });

  it("resolves a spacing token to the number the primitives declare", () => {
    const withGap = JSON.parse(JSON.stringify(doc));
    withGap.pages[0].root.children[0].props.gap = "spacing.4";
    const { ops } = compile(withGap, { registries, spacing });
    const frame = ops.find((o) => o.layout?.gap !== undefined);
    assert.equal(frame.layout.gap, spacing["spacing.4"]);
    assert.equal(typeof frame.layout.gap, "number");
  });
});

describe("the adapter cannot reach Figma, and the log proves it", () => {
  it("imports no network client", () => {
    const source = readFileSync(join(ROOT, "scripts/create-engines/figma-compiler.mjs"), "utf8");
    for (const forbidden of ["node:http", "node:https", "undici", "fetch(", "XMLHttpRequest"]) {
      assert.equal(source.includes(forbidden), false, `figma-compiler.mjs mentions ${forbidden}`);
    }
  });

  it("rejects an operation carrying a URL", () => {
    assert.throws(() => assertLocalOnly({ ops: [{ op: "createFrame", handle: "fig_1", src: "https://figma.com/file/x" }] }), /local only/);
  });

  it("rejects a parent handle this adapter did not mint", () => {
    assert.throws(() => assertLocalOnly({ ops: [{ op: "appendChild", parent: "fig_999", child: "fig_1" }] }), /did not mint/);
  });
});

describe("the compiler fails closed", () => {
  it("refuses a document the canonical validator rejects", () => {
    const invalid = JSON.parse(readFileSync(join(ROOT, "docs/create/fixtures/invalid/unknown-block-ref.json"), "utf8"));
    assert.throws(() => compile(invalid, { registries, spacing }), /canonical validator rejects/);
  });

  it("refuses a node kind v1 does not have", () => {
    const withLayout = JSON.parse(JSON.stringify(doc));
    withLayout.pages[0].root.children[0] = { id: "node_99", kind: "layout", ref: "layout:stack" };
    // validation off, so the failure proves the compiler's own guard rather than the validator's
    assert.throws(() => compile(withLayout, { registries, spacing, validate: false }), /unsupported node kind .*layout/);
  });

  it("refuses a spacing token the primitives do not declare", () => {
    const bogus = JSON.parse(JSON.stringify(doc));
    bogus.pages[0].root.children[0].props.gap = "spacing.99";
    assert.throws(() => compile(bogus, { registries, spacing }), /unknown spacing token .*spacing\.99/);
  });

  it("a fresh adapter starts empty, so two compiles cannot share a log", () => {
    const a = inMemoryAdapter();
    assert.deepEqual(a.finish().ops, []);
  });
});
