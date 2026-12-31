import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ROOT, loadRegistries } from "../contracts.mjs";
import { buildBlueprint, mockProvider } from "../blueprint.mjs";
import { loadSpacing } from "../figma-compiler.mjs";
import { CODES, inspect, restrictionReport, worst } from "../quality.mjs";

const registries = loadRegistries();
const spacing = loadSpacing();
const options = { registries, spacing };
const { doc } = buildBlueprint({ brief: "A storefront for a commerce shop with pricing", registries });
const clone = () => JSON.parse(JSON.stringify(doc));

describe("a blueprint this engine has nothing to say about", () => {
  it("reports no findings at all", () => {
    const { findings, worst: level } = inspect(doc, options);
    assert.deepEqual(findings, []);
    assert.equal(level, null);
  });
});

describe("the rules, each with a control that must not fire", () => {
  it("flags a distance that is not a spacing token, and accepts one that is", () => {
    const bad = clone();
    bad.pages[0].root.children[0].props.gap = "12px";
    const flagged = inspect(bad, options).findings;
    assert.deepEqual(flagged.map((f) => f.code), ["raw-dimension"]);
    assert.equal(flagged[0].severity, "blocking");

    const good = clone();
    good.pages[0].root.children[0].props.gap = "spacing.4";
    assert.deepEqual(inspect(good, options).findings, []);
  });

  it("flags two siblings captioned the same, and accepts captions that differ", () => {
    const bad = clone();
    bad.pages[0].root.children[1].props.caption = bad.pages[0].root.children[0].props.caption;
    assert.deepEqual(inspect(bad, options).findings.map((f) => f.code), ["duplicate-sibling-caption"]);
    assert.deepEqual(inspect(doc, options).findings, []);
  });

  it("flags a page with nothing under its root", () => {
    const empty = buildBlueprint({ brief: "commerce shop", provider: mockProvider({ sectionsPerPage: 0 }), registries }).doc;
    const codes = new Set(inspect(empty, options).findings.map((f) => f.code));
    assert.deepEqual([...codes], ["empty-page"]);
  });

  const withInput = (props) => {
    const next = clone();
    next.pages[0].root.children[0] = { id: next.pages[0].root.children[0].id, kind: "component", ref: "component:Input", props };
    return next;
  };

  it("flags a component whose accessible name is blank or not text", () => {
    for (const label of ["", "   ", null, 7]) {
      const findings = inspect(withInput({ label }), options).findings;
      assert.deepEqual(findings.map((f) => [f.code, f.severity]), [["missing-accessible-name", "blocking"]], `label ${JSON.stringify(label)}`);
    }
    assert.deepEqual(inspect(withInput({ label: "Email address" }), options).findings, []);
  });

  it("accepts an omitted name, because the exporter fills it from the adapter's default", () => {
    assert.deepEqual(inspect(withInput({ placeholder: "you@example.com" }), options).findings, []);
    assert.deepEqual(inspect(withInput({}), options).findings, []);
  });

  it("flags a node left unattributed in a document that attributes the others", () => {
    const bad = clone();
    delete bad.provenance[bad.pages[0].root.children[0].id];
    assert.deepEqual(inspect(bad, options).findings.map((f) => f.code), ["provenance-gap"]);
  });

  it("emits only codes it declares", () => {
    const bad = clone();
    bad.pages[0].root.children[0].props.gap = "12px";
    bad.pages[0].root.children[1].props.caption = bad.pages[0].root.children[0].props.caption;
    for (const finding of inspect(bad, options).findings) assert.ok(CODES.includes(finding.code), `undeclared code ${finding.code}`);
  });
});

describe("it never contradicts the canonical validator", () => {
  it("answers an invalid document with one finding and no style advice", () => {
    const dir = join(ROOT, "docs/create/fixtures/invalid");
    const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "EXPECTATIONS.json");
    assert.ok(files.length >= 10, `expected the invalid corpus, found ${files.length} files`);
    for (const file of files) {
      const invalid = JSON.parse(readFileSync(join(dir, file), "utf8"));
      const { findings } = inspect(invalid, options);
      assert.deepEqual(findings.map((f) => f.code), ["not-valid"], `${file} produced ${findings.map((f) => f.code).join(", ")}`);
      assert.equal(findings[0].severity, "blocking");
    }
  });
});

describe("the aggregate is the floor, never an average", () => {
  it("reports blocking when one blocking finding sits among many advisory ones", () => {
    const findings = [
      { code: "empty-page", severity: "advisory" },
      { code: "duplicate-sibling-caption", severity: "advisory" },
      { code: "raw-dimension", severity: "blocking" },
      { code: "provenance-gap", severity: "advisory" },
    ];
    assert.equal(worst(findings), "blocking");
  });

  it("reports nothing for an empty set, rather than a passing grade", () => {
    assert.equal(worst([]), null);
  });

  it("exposes no score", () => {
    const report = inspect(doc, options);
    for (const key of ["score", "grade", "percent", "rating"]) assert.equal(key in report, false, `the report exposes ${key}`);
  });
});

describe("the specialist-restricted position", () => {
  const report = restrictionReport(registries);

  it("is the eight Pro rows, none of them verified", () => {
    assert.equal(report.total, 8);
    assert.equal(report.verified, 0);
    assert.equal(report.rows.length, 8);
    for (const row of report.rows) assert.equal(row.status, "planned");
  });

  it("states that it cannot classify a document, and why", () => {
    assert.equal(report.appliesToDocuments, false);
    assert.match(report.reason, /verified commercial pro entry/);
  });

  it("classifies nothing in a real document", () => {
    const { findings } = inspect(doc, options);
    assert.equal(findings.some((f) => /restrict/.test(f.code)), false);
  });
});
