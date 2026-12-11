import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allocator, catalogue, kebab, loadRegistries, restrictedByDependency, restrictedCapabilities, restrictionFacts } from "../contracts.mjs";
import { pascal } from "../blueprint.mjs";

const registries = loadRegistries();

describe("the shared id allocator", () => {
  it("mints monotonically and reports the frontier, not a count", () => {
    const ids = allocator(1);
    assert.deepEqual([ids.mint(), ids.mint(), ids.mint()], ["node_1", "node_2", "node_3"]);
    assert.equal(ids.frontier(), 4);
  });

  it("refuses a start that could mint node_0, which the schema's pattern forbids", () => {
    assert.throws(() => allocator(0), /positive integer/);
    assert.throws(() => allocator(1.5), /positive integer/);
  });
});

describe("the catalogue the engines choose from", () => {
  const cat = catalogue(registries);

  it("is non-empty in all four spaces", () => {
    for (const [space, ids] of Object.entries(cat)) assert.ok(ids.length > 0, `${space} is empty`);
  });

  it("is sorted, so an engine iterating it cannot depend on file order", () => {
    for (const [space, ids] of Object.entries(cat)) assert.deepEqual(ids, [...ids].sort(), `${space} is not sorted`);
  });

  it("round-trips every component slug through PascalCase exactly", () => {
    // The day an acronym component (InputOTP → input-otp → InputOtp) is added, this fails here
    // rather than in a blueprint that emits a reference with the wrong identity.
    const lossy = cat.components.filter((slug) => kebab(pascal(slug)) !== slug);
    assert.deepEqual(lossy, [], `these slugs do not survive kebab(pascal(slug)): ${lossy.join(", ")}`);
  });
});

describe("the specialist-restricted set", () => {
  const rows = restrictedCapabilities(registries);
  const facts = restrictionFacts(registries);

  it("is exactly the eight commercial Pro rows", () => {
    assert.equal(rows.length, 8);
    assert.equal(facts.total, 8);
  });

  it("contains no verified entry today, because every Pro row is planned with no evidence", () => {
    assert.equal(facts.planned, 8);
    assert.equal(facts.verified, 0);
    for (const row of rows) assert.deepEqual(row.evidence, [], `${row.name} unexpectedly carries evidence`);
  });

  it("never propagates restriction to the Core capabilities a Pro row depends on", () => {
    // "DataGrid advanced" dependsOn "DataGrid". DataGrid is Core and must stay unrestricted: the
    // whole MIT catalogue would otherwise be restricted by the existence of planned Pro rows above it.
    assert.ok(facts.coreDependencies.includes("DataGrid"));
    const core = registries.capabilities.families
      .flatMap((f) => f.capabilities)
      .find((c) => c.name === "DataGrid");
    assert.equal(core.tier, "core");
    assert.equal(restrictedByDependency(core), false);
    assert.equal(rows.some((r) => r.name === "DataGrid"), false);
  });
});
