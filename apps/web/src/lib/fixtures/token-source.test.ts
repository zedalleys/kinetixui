import { describe, expect, it } from "vitest";
import { cubicBezier, rampOf, readTokenFile, under } from "./token-source";
import { readMotionReference } from "./motion-source";

/**
 * What these assert, and what they deliberately do not.
 *
 * They do NOT assert token VALUES. A test that says `spacing.4` is `16px` is a third copy of a value
 * whose single source is the token file, and changing a token would then require changing a test that
 * adds nothing — the generators and `check:token-contract` already hold the values.
 *
 * They assert the reader's PROPERTIES: that every alias resolves, that a resolved value is never left as
 * a `{reference}` string, that a composite type survives as an object rather than being flattened, and
 * that the motion reference reports the contract's own `status` rather than a word of its own. Those are
 * the things that could go wrong without any token changing.
 */

describe("token source reader", () => {
  it("resolves every alias in both semantic colour files", async () => {
    for (const file of ["semantic/color.light.json", "semantic/color.dark.json"]) {
      const read = await readTokenFile(file, ["primitives/color.json", "primitives/opacity.json"]);
      expect(read.unresolved, `${file} has unresolved aliases`).toEqual([]);
      expect(read.leaves.length).toBeGreaterThan(0);
    }
  });

  it("leaves no resolved value still wearing its braces", async () => {
    const read = await readTokenFile("semantic/color.light.json", ["primitives/color.json", "primitives/opacity.json"]);
    const unfollowed = read.leaves.filter(
      (leaf) => typeof leaf.resolved === "string" && /^\{.+\}$/.test(leaf.resolved),
    );
    expect(unfollowed).toEqual([]);
  });

  it("keeps the alias as written alongside the value it resolves to", async () => {
    const read = await readTokenFile("semantic/color.light.json", ["primitives/color.json", "primitives/opacity.json"]);
    const aliased = read.leaves.filter((leaf) => typeof leaf.raw === "string" && leaf.raw.startsWith("{"));
    expect(aliased.length).toBeGreaterThan(0);
    for (const leaf of aliased) expect(leaf.raw).not.toBe(leaf.resolved);
  });

  it("returns only the layer that was asked for, not the layer loaded for resolution", async () => {
    const semantic = await readTokenFile("semantic/color.light.json", ["primitives/color.json"]);
    const primitives = await readTokenFile("primitives/color.json");
    const ramps = semantic.leaves.filter((leaf) => rampOf(leaf.name));
    expect(ramps, "a primitive ramp step leaked into the semantic layer").toEqual([]);
    expect(primitives.leaves.filter((leaf) => rampOf(leaf.name)).length).toBeGreaterThan(100);
  });

  it("hands a composite token over whole rather than flattening it", async () => {
    const read = await readTokenFile("semantic/typography.json", [
      "primitives/typography.json",
      "primitives/dimension.json",
    ]);
    const composite = read.leaves.find((leaf) => leaf.type === "typography");
    expect(composite).toBeDefined();
    expect(typeof composite?.resolved).toBe("object");
  });

  it("reports an alias that points at nothing instead of silently producing null", async () => {
    // A negative control over the reader itself: a layer deliberately NOT loaded.
    const orphaned = await readTokenFile("semantic/color.light.json");
    expect(orphaned.unresolved.length).toBeGreaterThan(0);
    expect(orphaned.unresolved.every((entry) => entry.startsWith("{"))).toBe(true);
  });

  it("recognises a ramp step and refuses a role name", () => {
    expect(rampOf("color.azure.700")).toEqual({ ramp: "azure", step: 700 });
    expect(rampOf("color.background")).toBeNull();
    expect(rampOf("color.azure.foreground")).toBeNull();
  });

  it("renders a cubic bezier only from four numbers", () => {
    expect(cubicBezier([0.2, 0, 0, 1])).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(cubicBezier([0.2, 0, 0])).toBeNull();
    expect(cubicBezier("ease-in-out")).toBeNull();
  });

  it("scopes `under` to the prefix and its children, never a sibling that starts the same way", async () => {
    const dimension = await readTokenFile("primitives/dimension.json");
    const spacing = under(dimension, "spacing");
    expect(spacing.length).toBeGreaterThan(0);
    expect(spacing.every((leaf) => leaf.name === "spacing" || leaf.name.startsWith("spacing."))).toBe(true);
    expect(under(dimension, "spac")).toEqual([]);
  });
});

describe("motion reference reader", () => {
  it("reports each role's status as the contract states it", async () => {
    const reference = await readMotionReference();
    expect(reference.roles.length).toBeGreaterThan(0);
    for (const role of reference.roles) {
      expect(["proven", "observed", "unstated"]).toContain(role.status);
    }
  });

  /**
   * The assertion that stops the page becoming marketing. The contract withholds `proven` from
   * `selection-indicator` on purpose — promotion needs a second platform consuming the role. If this
   * ever reads `proven`, either the contract changed (fine, and then this test should be updated with
   * the reason) or something is upgrading a status on the way through.
   */
  it("does not upgrade the one role the contract deliberately holds at `observed`", async () => {
    const reference = await readMotionReference();
    const indicator = reference.roles.find((role) => role.id === "selection-indicator");
    expect(indicator?.status).toBe("observed");
    expect(indicator?.note).toMatch(/observed rather than proven/i);
  });

  it("carries every declared deviation with its reason", async () => {
    const reference = await readMotionReference();
    const withDeviations = reference.roles.filter((role) => role.deviations.length);
    expect(withDeviations.length).toBeGreaterThan(0);
    for (const role of withDeviations) {
      for (const deviation of role.deviations) {
        expect(deviation.reason.length, `${role.id} deviation has no reason`).toBeGreaterThan(20);
        expect(deviation.platform).not.toBe("unknown");
      }
    }
  });

  it("resolves every tier a role names to a real duration value", async () => {
    const reference = await readMotionReference();
    const tiers = new Set(reference.tiers.map((tier) => tier.id));
    const missing: string[] = [];
    for (const role of reference.roles) {
      for (const id of role.duration) if (!tiers.has(id)) missing.push(`${role.id} → ${id}`);
    }
    expect(missing).toEqual([]);
  });

  it("resolves every easing a role names to a real curve", async () => {
    const reference = await readMotionReference();
    const easings = new Set(reference.easings.map((easing) => easing.id));
    const missing: string[] = [];
    for (const role of reference.roles) {
      for (const id of role.easing) if (!easings.has(id)) missing.push(`${role.id} → ${id}`);
    }
    expect(missing).toEqual([]);
  });

  it("has a contract sentence for every reduced form a role declares", async () => {
    const reference = await readMotionReference();
    const missing = reference.roles
      .map((role) => role.reducedForm)
      .filter((form) => !(form in reference.reducedForms));
    expect(missing).toEqual([]);
  });
});
