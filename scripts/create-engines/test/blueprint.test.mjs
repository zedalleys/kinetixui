import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { check, loadRegistries } from "../contracts.mjs";
import { buildBlueprint, mockProvider, words } from "../blueprint.mjs";

const registries = loadRegistries();
const BRIEF = "A storefront for a small commerce shop with pricing and testimonials";
const allNodes = (doc) => {
  const out = [];
  const walk = (n) => {
    out.push(n);
    (n.children ?? []).forEach(walk);
  };
  for (const page of doc.pages) walk(page.root);
  return out;
};

describe("a blueprint the canonical validator accepts", () => {
  it("passes the same validator check:create-schema runs", () => {
    const { doc } = buildBlueprint({ brief: BRIEF, registries });
    const verdict = check(doc, { registries });
    assert.deepEqual(verdict.errors, []);
    assert.equal(verdict.ok, true);
  });

  it("allocates node ids densely from 1 and sets nextNodeId to the frontier", () => {
    const { doc } = buildBlueprint({ brief: BRIEF, registries });
    const numbers = allNodes(doc).map((n) => Number(n.id.replace("node_", "")));
    assert.deepEqual([...numbers].sort((a, b) => a - b), numbers.slice().sort((a, b) => a - b));
    assert.equal(new Set(numbers).size, numbers.length, "ids are not unique");
    assert.equal(Math.min(...numbers), 1);
    assert.equal(doc.nextNodeId, Math.max(...numbers) + 1);
  });

  it("attributes every node it minted, and names what produced it", () => {
    const { doc, provenanceCount } = buildBlueprint({ brief: BRIEF, registries });
    const nodes = allNodes(doc);
    assert.equal(provenanceCount, nodes.length);
    for (const node of nodes) {
      const record = doc.provenance[node.id];
      assert.ok(record, `${node.id} has no provenance`);
      assert.equal(record.by, "ai");
      assert.match(record.model, /^mock-deterministic\//);
    }
  });

  it("gives every page a distinct route, with the first at /", () => {
    const { doc } = buildBlueprint({ brief: BRIEF, provider: mockProvider({ pageCount: 4 }), registries });
    const routes = doc.pages.map((p) => p.route);
    assert.equal(routes[0], "/");
    assert.equal(new Set(routes).size, routes.length, `duplicate route in ${routes.join(", ")}`);
  });
});

describe("page ids, which this engine allocates and a provider cannot choose", () => {
  const build = (...names) =>
    buildBlueprint({
      brief: BRIEF,
      registries,
      provider: {
        id: "test-pages", model: "test",
        propose: ({ catalogue }) => ({
          domain: `domain:${catalogue.domains[0]}`, name: "Pages",
          pages: names.map((name) => ({ name, sections: [{ kind: "block", ref: `block:${catalogue.blocks[0]}`, props: { caption: name } }] })),
        }),
      },
    }).doc;

  for (const names of [["Landing", "Home"], ["Home", "Home"], ["Landing", "Home", "Home 2"], ["Landing", "Home 2", "Home"], ["Landing", "Home", "Home", "Home"]]) {
    it(`accepts ${names.join(", ")}`, () => {
      const doc = build(...names);
      assert.deepEqual(check(doc, { registries }).errors, []);
      assert.equal(new Set(doc.pages.map((p) => p.id)).size, names.length);
      assert.equal(doc.pages[0].id, "page_home");
    });
  }

  it("leaves every id that did not collide as it was", () => {
    assert.deepEqual(build("Home", "Pricing", "About us").pages.map((p) => p.id), ["page_home", "page_pricing", "page_about-us"]);
  });
});

describe("the deterministic mock provider", () => {
  it("produces a byte-identical document for the same brief", () => {
    const a = buildBlueprint({ brief: BRIEF, registries });
    const b = buildBlueprint({ brief: BRIEF, registries });
    assert.equal(JSON.stringify(a.doc), JSON.stringify(b.doc));
  });

  it("lets the brief decide the domain, by whole words rather than substrings", () => {
    // "developer-platforms" contains "for". A substring scorer ties it with the domain the brief
    // actually names and the seeded tiebreak then decides — reproducible but arbitrary.
    const cases = {
      "A storefront for a commerce shop": "domain:commerce",
      "An education enrolment portal for a school": "domain:education",
      "Agriculture field monitoring with soil alerts": "domain:agriculture",
    };
    for (const [brief, expected] of Object.entries(cases)) {
      assert.equal(buildBlueprint({ brief, registries }).doc.domain, expected, `brief: ${brief}`);
    }
  });

  it("takes words of three letters or more, de-duplicated, in order", () => {
    assert.deepEqual(words("A commerce shop, a commerce shop!"), ["commerce", "shop"]);
  });
});

describe("the engine fails closed rather than returning a plausible document", () => {
  const providerProposing = (proposal) => ({ id: "test", model: "test/1", propose: () => proposal });

  it("refuses an unknown domain, and names the ones it knows", () => {
    assert.throws(
      () => buildBlueprint({ brief: BRIEF, provider: providerProposing({ domain: "domain:aerospace", name: "x", pages: [] }), registries }),
      /unknown domain .*aerospace.*Known: /s,
    );
  });

  it("refuses an unknown block reference instead of dropping the section", () => {
    assert.throws(
      () =>
        buildBlueprint({
          brief: BRIEF,
          provider: providerProposing({ domain: "domain:commerce", name: "x", pages: [{ name: "Home", sections: [{ kind: "block", ref: "block:invented-shelf" }] }] }),
          registries,
        }),
      /unknown block ref block:invented-shelf/,
    );
  });

  it("refuses an invented identifier space, even when it is prefixed", () => {
    assert.throws(
      () =>
        buildBlueprint({
          brief: BRIEF,
          provider: providerProposing({ domain: "domain:commerce", name: "x", pages: [{ name: "Home", sections: [{ kind: "widget", ref: "widget:thing" }] }] }),
          registries,
        }),
      /must be block: or component:/,
    );
  });

  it("refuses an empty brief and a provider that does not meet the contract", () => {
    assert.throws(() => buildBlueprint({ brief: "   ", registries }), /non-empty string/);
    assert.throws(() => buildBlueprint({ brief: BRIEF, provider: { id: "x", model: "y" }, registries }), /missing "propose"/);
    assert.throws(() => buildBlueprint({ brief: BRIEF, provider: { id: "x", model: "y", propose: 1 }, registries }), /must be a function/);
  });
});
