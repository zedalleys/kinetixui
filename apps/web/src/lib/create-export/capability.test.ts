// @vitest-environment node
/**
 * capability.test.ts — the capability description is derived, and it does not overstate.
 *
 * The second test is the one that matters: it does not check that REQUIRED_PROPS says what this file
 * says, it checks that `validateProps` AGREES. A capability description that claims a property is
 * optional when the registry rejects an empty value is how a provider is led into producing output
 * that fails validation, so the claim is tested against the validator rather than against itself.
 */
import { describe, expect, it } from "vitest";
import { ADAPTERS, validateProps } from "../create-studio/registry";
import { EXPORT_TARGETS } from "../create/export-targets";
import { describeCapability, deriveRequired, exportCapability, REQUIRED_PROPS } from "./capability";
import { EXPORTABLE_REFS } from "./adapter";

describe("the exportable capability surface", () => {
  it("is derived from ADAPTERS, with every exportable ref described exactly once", () => {
    const capability = exportCapability();
    const described = [...capability.components, ...capability.layouts].map((r) => r.ref).sort();
    expect(described).toEqual([...EXPORTABLE_REFS].sort());
    expect(new Set(described).size).toBe(described.length);
    for (const entry of [...capability.components, ...capability.layouts]) {
      expect(Object.keys(ADAPTERS[entry.ref].controls).sort()).toEqual(entry.properties.map((p) => p.name).sort());
      expect(entry.container).toBe(ADAPTERS[entry.ref].container);
    }
  });

  it("probes validateProps for required properties rather than remembering them", () => {
    const capability = exportCapability();
    for (const entry of [...capability.components, ...capability.layouts]) {
      for (const property of entry.properties) {
        if (property.type !== "text") continue;
        const errors = validateProps(entry.ref, { [property.name]: "   " });
        expect(property.required, `${entry.ref}.${property.name}: capability says ${property.required}, validateProps says ${errors.length > 0} (${errors.join("; ")})`).toBe(errors.length > 0);
      }
    }
  });

  it("declares the same set it probes, so a rule leaving the registry is noticed", () => {
    // The probe keeps the capability correct whatever the registry does. The declaration is the
    // tripwire: if an accessible-name rule is removed, the probe quietly agrees and this fails.
    const declared = Object.fromEntries(Object.entries(REQUIRED_PROPS).map(([ref, names]) => [ref, [...names].sort()]));
    const probed = Object.fromEntries(
      EXPORTABLE_REFS.map((ref) => [ref, [...deriveRequired(ref)].sort()]).filter(([, names]) => (names as string[]).length > 0),
    );
    expect(probed).toEqual(declared);
  });

  it("claims no interaction it cannot emit, and no platform it does not write", () => {
    const capability = exportCapability();
    expect(capability.interactions.supported).toEqual([]);
    expect(capability.interactions.reason.length).toBeGreaterThan(40);
    expect(capability.platforms.map((p) => p.target).sort()).toEqual([...EXPORT_TARGETS].sort());
    expect(capability.platforms.filter((p) => p.emitted).map((p) => p.target)).toEqual(["web-css"]);
    for (const platform of capability.platforms) expect(platform.reason.length).toBeGreaterThan(20);
  });

  it("names the block limitation and every other exclusion with a reason", () => {
    const capability = exportCapability();
    expect(capability.unsupported.some((u) => u.subject.startsWith("block:"))).toBe(true);
    for (const entry of capability.unsupported) expect(entry.reason.length).toBeGreaterThan(20);
  });

  it("describes itself to a provider in a text that carries every ref and every enum member", () => {
    const capability = exportCapability();
    const text = describeCapability(capability);
    for (const ref of EXPORTABLE_REFS) expect(text).toContain(ref);
    for (const entry of [...capability.components, ...capability.layouts])
      for (const property of entry.properties)
        for (const value of property.values ?? []) expect(text).toContain(value);
    expect(text).toContain("ONLY");
  });
});
