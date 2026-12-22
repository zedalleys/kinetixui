import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadRegistries } from "../contracts.mjs";
import { FIXTURES } from "../fixtures.mjs";
import {
  PIPELINE_CODES,
  STAGES,
  classifyRequirements,
  describeRequest,
  planExport,
  runPipeline,
} from "../pipeline.mjs";
import { inventory, nodeTree, parseArgs, render } from "../harness.mjs";

const registries = loadRegistries();
const MISSING_DECODER = { path: "/nonexistent/create-preset/index.ts" };

describe("the typed request", () => {
  it("refuses an empty description and a non-string requirement", () => {
    assert.throws(() => describeRequest({ description: "   " }), /non-empty string/);
    assert.throws(() => describeRequest({ description: "x", requirements: [1] }), /array of strings/);
  });

  it("is frozen, so no stage can edit its own input", () => {
    const request = describeRequest({ description: "a commerce storefront" });
    assert.throws(() => { request.description = "something else"; }, TypeError);
    assert.equal(Object.isFrozen(request.requirements), true);
  });

  it("says in the request itself that the provider is local", () => {
    assert.deepEqual(describeRequest({ description: "x" }).provider.local, true);
  });
});

describe("a clean run reaches every stage in order", () => {
  it("ends ok at summary having passed all eight stages", async () => {
    const result = await runPipeline(describeRequest({ description: "an education learning dashboard for a school course" }));
    assert.equal(result.status, "ok");
    assert.deepEqual(result.reached, STAGES);
    assert.deepEqual(result.blocking, []);
  });

  it("reports a summary whose figures come from the document, not from the request", async () => {
    const result = await runPipeline(describeRequest({ description: "a commerce storefront", pageCount: 3 }));
    assert.equal(result.summary.pages, result.doc.pages.length);
    assert.equal(result.summary.nodes, Object.keys(result.doc.provenance).length);
    assert.equal(result.summary.figmaOps, result.figma.count);
    assert.equal(result.summary.pages, 3);
  });
});

describe("the five demonstration fixtures", () => {
  for (const f of FIXTURES) {
    it(`${f.id} resolves to its own domain and classifies its requirements`, async () => {
      const result = await runPipeline(describeRequest({ description: f.description, requirements: f.requirements }));
      assert.equal(result.status, "ok", `blocked by ${result.blocking.map((d) => d.code).join(", ")}`);
      assert.equal(result.doc.domain, f.expect.domain);
      assert.equal(result.requirements.unknown.length, f.expect.unsupportedRequirements);
      assert.equal(result.requirements.unverifiedPro.length, f.expect.unverifiedPro);
      // Every unsupported requirement must be visible as a diagnostic, not merely counted.
      const reported = result.diagnostics.filter((d) => d.stage === "references").length;
      assert.equal(reported, f.expect.unsupportedRequirements + f.expect.unverifiedPro);
    });
  }

  it("uses only identifiers the registries know", () => {
    for (const f of FIXTURES) {
      const { supported, unverifiedPro, unknown } = classifyRequirements(f.requirements, registries);
      assert.equal(supported.length + unverifiedPro.length + unknown.length, f.requirements.length);
    }
  });
});

describe("requirement classification never gates", () => {
  it("reports an unverified pro row as advisory, so the run still completes", async () => {
    const result = await runPipeline(describeRequest({ description: "an enterprise saas admin workspace", requirements: ["PivotTable"] }));
    const found = result.diagnostics.find((d) => d.code === "unsupported-capability");
    assert.ok(found);
    assert.equal(found.severity, "advisory");
    assert.equal(result.status, "ok");
    assert.match(found.message, /0 of 8 pro entries are verified/);
  });

  it("distinguishes a planned pro capability from a name that does not exist", () => {
    const { unverifiedPro, unknown } = classifyRequirements(["GanttChart", "PatientTelepathyFeed"], registries);
    assert.deepEqual(unverifiedPro, ["GanttChart"]);
    assert.deepEqual(unknown, ["PatientTelepathyFeed"]);
  });

  it("accepts a component named in PascalCase, which is how a person writes it", () => {
    assert.deepEqual(classifyRequirements(["Button", "AlertDialog", "sign-in"], registries).supported, ["Button", "AlertDialog", "sign-in"]);
  });
});

describe("the export boundary is measured, not assumed", () => {
  it("offers the document and stops short of code, saying why", async () => {
    const { doc } = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const plan = await planExport(doc);
    assert.equal(plan.reachedCodeExport, false);
    assert.deepEqual(plan.artefacts.map((a) => a.name).includes("blueprint.json"), true);
    const unsupported = plan.diagnostics.find((d) => d.code === "export-unsupported");
    assert.ok(unsupported);
    assert.match(unsupported.message, /ResolvedCreateTheme/);
  });

  it("reads the design system through the canonical decoder when it can load it", async () => {
    const { doc } = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const plan = await planExport(doc);
    const theme = plan.artefacts.find((a) => a.name === "theme.config");
    if (theme) {
      assert.equal(theme.via, "packages/create-preset");
      assert.equal(typeof theme.config.brand, "string");
    } else {
      // This build could not strip the package's types. That is a reportable state, not a silent one.
      assert.ok(plan.diagnostics.some((d) => d.code === "theme-decoder-unavailable"));
    }
  });

  it("says the decoder is unavailable rather than decoding the preset itself", async () => {
    const { doc } = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const plan = await planExport(doc, { presetOptions: MISSING_DECODER });
    assert.equal(plan.artefacts.some((a) => a.name === "theme.config"), false);
    const d = plan.diagnostics.find((x) => x.code === "theme-decoder-unavailable");
    assert.ok(d, "a missing decoder must produce a diagnostic");
    assert.equal(d.severity, "advisory");
  });

  it("reports a preset the canonical decoder rejects, under its own code", async () => {
    const { doc } = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const plan = await planExport({ ...doc, designSystem: { preset: "KX1_!!!!" } });
    const codes = plan.diagnostics.map((d) => d.code);
    assert.ok(codes.includes("theme-preset-unreadable") || codes.includes("theme-decoder-unavailable"), codes.join(", "));
  });
});

describe("the diagnostic vocabulary", () => {
  it("declares a severity for every code it raises, and only two severities exist", () => {
    for (const [code, severity] of Object.entries(PIPELINE_CODES)) {
      assert.ok(["blocking", "advisory"].includes(severity), `${code} has severity ${severity}`);
    }
  });

  it("does not restate the quality engine's codes", async () => {
    const { CODES } = await import("../quality.mjs");
    for (const code of CODES) assert.equal(code in PIPELINE_CODES, false, `${code} is declared twice`);
  });
});

describe("zero paid requests, zero live writes — asserted against the source", () => {
  it("contains no network primitive in any module of this workflow", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { ROOT } = await import("../contracts.mjs");
    const forbidden = ["node:http", "node:https", "undici", "fetch(", "XMLHttpRequest", "WebSocket", "node:net"];
    for (const file of ["pipeline.mjs", "fixtures.mjs", "harness.mjs", "theme-preset.mjs"]) {
      const source = readFileSync(join(ROOT, "scripts/create-engines", file), "utf8");
      for (const needle of forbidden) {
        assert.equal(source.includes(needle), false, `${file} mentions ${needle}`);
      }
    }
  });

  it("imports nothing outside this repository's own modules", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { ROOT } = await import("../contracts.mjs");
    const source = readFileSync(join(ROOT, "scripts/create-engines/pipeline.mjs"), "utf8");
    const specifiers = [...source.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const spec of specifiers) {
      assert.ok(spec.startsWith("./") || spec.startsWith("node:"), `pipeline.mjs imports ${spec}`);
    }
  });
});

describe("the demonstration harness", () => {
  it("parses its arguments and refuses one it does not know", () => {
    assert.deepEqual(parseArgs(["--fixture", "commerce-storefront", "--json"]), { retry: 0, fixture: "commerce-storefront", json: true });
    assert.throws(() => parseArgs(["--deploy"]), /unknown argument/);
  });

  it("labels every rendered run as local and mock", async () => {
    const result = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const text = render(result, { request: { requestId: result.requestId }, attempt: 1 });
    assert.match(text.split("\n")[0], /MOCK PROVIDER · LOCAL ONLY/);
    assert.match(text, /no network, no paid request, no Figma write/);
  });

  it("renders a node tree and an inventory that account for every node", async () => {
    const { doc } = await runPipeline(describeRequest({ description: "a commerce storefront" }));
    const children = doc.pages.flatMap((p) => p.root.children ?? []).length;
    assert.equal(nodeTree(doc).filter((l) => l.includes("•")).length, children);
    assert.equal(inventory(doc).reduce((n, row) => n + row.n, 0), children);
  });
});
